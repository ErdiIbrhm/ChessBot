/**
 * Le robot : décide quand chercher un coup, l'obtient de Stockfish, le vérifie avec Chess.js
 * et le transmet à l'interface. Module sans DOM (testé avec Node et un faux moteur).
 *
 * Protections contre les coups « hors de propos » :
 * - un numéro de génération est incrémenté à chaque nouvelle partie, abandon ou annulation :
 *   un résultat qui revient avec une ancienne génération est ignoré ;
 * - la position (FEN) est comparée avant/après la recherche : un résultat calculé pour une autre
 *   position est ignoré ;
 * - le coup proposé doit figurer dans les coups légaux de Chess.js, sinon il est refusé ;
 * - jamais deux recherches en même temps, jamais de recherche si ce n'est pas le tour du robot,
 *   si la partie est en pause ou si elle est terminée ;
 * - pause pendant la réflexion : cancel() invalide la recherche ; à la reprise, update() en relance une
 *   nouvelle sur la même position (même niveau, temps complet).
 */
import { DIFFICULTIES, ENGINE_GIVE_UP_AFTER_MS, ENGINE_STOP_AFTER_MS } from '../config.js';

/** Marge du délai global de réflexion au-delà du délai du moteur (4800 + 150 = 4950 ms < 5 s). */
const DEADLINE_MARGIN_MS = 150;

/** Rejette si la promesse n'aboutit pas dans le délai. */
function withDeadline(promise, ms) {
    let timer;
    const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`moteur sans réponse après ${ms} ms`)), ms);
    });
    return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/**
 * @param {object} options
 * @param {() => Promise<import('./engine.js').EngineClient>} options.getEngine fournit un moteur initialisé
 * @param {(move: {from: string, to: string, promotion?: string}) => boolean} options.playMove joue le coup dans la partie affichée
 * @param {() => void} options.onChange appelé quand l'état du robot change (réflexion, erreur)
 * @param {() => number} [options.random] hasard pour le coup de secours (injectable pour les tests)
 * @param {object} [options.limits] délais (injectables pour les tests)
 */
export function createRobot({ getEngine, playMove, onChange, random = Math.random, limits = {} }) {
    const stopAfterMs = limits.stopAfterMs ?? ENGINE_STOP_AFTER_MS;
    const giveUpAfterMs = limits.giveUpAfterMs ?? ENGINE_GIVE_UP_AFTER_MS;

    let game = null;
    let level = null;
    let generation = 0;
    let thinking = false;
    let enabled = true;
    let engineError = null;
    let last = null; // informations sur le dernier coup du robot (durée, origine)

    function setThinking(value) {
        thinking = value;
        onChange();
    }

    /** Le robot doit-il jouer maintenant ? Jamais en pause ni après la fin de la partie (mat, nulle, abandon). */
    function shouldPlay() {
        return enabled && game !== null && !thinking && !game.isPaused()
            && game.turn === game.robotColor && !game.getStatus().isOver;
    }

    async function think() {
        const myGeneration = generation;
        const fen = game.chess.fen();
        setThinking(true);

        const started = Date.now();
        let result = null;
        let source;
        try {
            // Délai global : même si le moteur est encore en cours de chargement ou muet, la réflexion
            // ne dépasse jamais giveUpAfterMs (+ petite marge), donc toujours moins de 5 s.
            result = await withDeadline(askEngine(fen), giveUpAfterMs + DEADLINE_MARGIN_MS);
            source = result.source;
            engineError = null;
        } catch (error) {
            engineError = error.message;
            source = 'fallback';
        }

        // Nouvelle partie, abandon ou annulation pendant la recherche : cancel() a déjà remis
        // l'état à zéro, le résultat est simplement oublié.
        if (myGeneration !== generation) {
            return;
        }
        // Position modifiée entre-temps : résultat périmé, on n'y touche pas.
        if (game.chess.fen() !== fen) {
            setThinking(false);
            return;
        }
        // Une recherche « cancelled » à génération inchangée n'a pas été annulée par le robot :
        // le moteur s'est arrêté ou a planté pendant la recherche. Elle n'a pas de coup :
        // le coup de secours ci-dessous évite de bloquer la partie.

        let move = result?.move ? toLegalMove(result.move) : null;
        if (!move) {
            // Moteur en panne, coup absent ou illégal : coup légal de secours, la partie continue.
            move = randomLegalMove();
            source = 'fallback';
        }
        last = { move, source, elapsedMs: Date.now() - started };
        thinking = false;
        playMove(move); // l'interface rappelle ensuite update() via onUpdate
    }

    /** Règle le niveau puis lance la recherche (attend l'initialisation du moteur si nécessaire). */
    async function askEngine(fen) {
        const engine = await getEngine();
        engine.setOption('Skill Level', level.skillLevel);
        return engine.search({ fen, movetime: level.movetime, stopAfterMs, giveUpAfterMs });
    }

    /** Vérifie un coup UCI (« e7e8q ») avec Chess.js ; renvoie null s'il est illégal. */
    function toLegalMove(uci) {
        const legal = game.chess.moves({ verbose: true }).find((m) => m.lan === uci);
        return legal ? { from: legal.from, to: legal.to, promotion: legal.promotion } : null;
    }

    function randomLegalMove() {
        const moves = game.chess.moves({ verbose: true });
        const m = moves[Math.floor(random() * moves.length)];
        return { from: m.from, to: m.to, promotion: m.promotion };
    }

    return {
        /**
         * Nouvelle partie : annule toute recherche en cours et retient la partie et le niveau.
         * @param {import('../game/game.js').ChessGame} newGame
         * @param {'easy'|'medium'|'hard'} difficulty
         */
        start(newGame, difficulty) {
            this.cancel();
            game = newGame;
            level = DIFFICULTIES[difficulty];
            last = null;
            getEngine().then((engine) => engine.newGame()).catch(() => {});
        },

        /** À appeler après chaque changement de la partie : lance la réflexion si c'est au robot. */
        update() {
            if (shouldPlay()) think();
        },

        /** Pause, abandon, retour au menu… : la recherche en cours est annulée et son résultat sera ignoré. */
        cancel() {
            generation += 1;
            if (thinking) {
                thinking = false;
                getEngine().then((engine) => engine.cancelSearch()).catch(() => {});
                onChange();
            }
        },

        /** Arrête le robot pour la partie en cours (utilisé par l'abandon). */
        stop() {
            this.cancel();
            game = null;
        },

        /** Active / désactive le robot (désactivation réservée aux tests automatisés). */
        setEnabled(value) {
            enabled = value;
            if (!value) this.cancel();
        },

        /** État lisible par l'interface (statut) et par les tests. */
        getInfo() {
            return {
                enabled,
                thinking,
                engineError,
                level: level && { skillLevel: level.skillLevel, movetime: level.movetime },
                last,
            };
        },
    };
}
