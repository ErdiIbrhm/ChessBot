/**
 * Point d'entrée de ChessBot : relie les boutons des écrans à la navigation, à l'état,
 * au contrôleur de l'échiquier et au robot.
 *
 * Parcours :
 *   Menu ──Nouvelle partie──► Configuration ──Commencer──► Partie ──Abandonner (confirmé)──► Fin
 *     │                          │ Retour                                                 │
 *     └──Quitter──► Au revoir    └──► Menu        Fin ──Recommencer──► Partie / ──Menu principal──► Menu
 *
 * Boucle de jeu : coup (joueur ou robot) → boardController.refreshAll() → onUpdate(partie)
 *   → panneaux et boutons réaffichés → robot.update() : si c'est au robot, il réfléchit puis joue
 *   → si la partie est terminée, écran de résultat après END_SCREEN_DELAY_MS.
 *
 * États d'une partie (une seule source de vérité : l'objet ChessGame) :
 *   en cours ⇄ en pause (Pause / Reprendre)   en cours → terminée (mat, nulle) ou abandonnée
 *   En pause ou terminée : aucun coup accepté (ChessGame.play), robot à l'arrêt (robot.shouldPlay).
 */
import { APP_VERSION, END_SCREEN_DELAY_MS, ENGINE_PATH } from './config.js';
import { getSettings, setSettings } from './state.js';
import { createResult } from './game/result.js';
import { ChessGame } from './game/game.js';
import { EngineClient } from './ai/engine.js';
import { createRobot } from './ai/robot.js';
import { showScreen } from './ui/screens.js';
import { fillConfigForm, readConfigForm, renderGameControls, renderGameHeader, renderResult } from './ui/views.js';
import { renderBoard } from './ui/board.js';
import { createBoardController } from './ui/boardController.js';
import { renderGamePanels } from './ui/panels.js';

const configForm = document.getElementById('config-form');
const abandonDialog = document.getElementById('dialog-abandon');
const boardElement = document.getElementById('board');

/* ---------- Moteur Stockfish (un seul Web Worker, recréé seulement s'il est tombé en panne) ---------- */

let engine = null;

/** Crée le moteur s'il n'existe pas ou s'il a échoué ; l'initialisation démarre aussitôt. */
function ensureEngine() {
    if (engine && !engine.failed) return;
    engine = new EngineClient({ createWorker: () => new Worker(ENGINE_PATH) });
    engine.init().then(
        (name) => console.info(`[ChessBot] ${name} prêt dans un Web Worker`),
        (error) => console.warn(`[ChessBot] Moteur indisponible : ${error.message}`),
    );
}

/** Moteur initialisé (la promesse échoue si le moteur est indisponible). */
function getEngine() {
    return engine.init().then(() => engine);
}

/* ---------- Robot et échiquier ---------- */

const robot = createRobot({
    getEngine,
    playMove: (move) => boardController.playOpponentMove(move),
    onChange: () => refreshPanels(),
});

const boardController = createBoardController({
    board: boardElement,
    promotionDialog: document.getElementById('dialog-promotion'),
    onUpdate: (game) => {
        renderGamePanels(game, robot.getInfo()); // historique, captures, avantage matériel, statut
        renderGameControls(game);                // Pause / Reprendre, Abandonner, voile de pause
        robot.update();                          // le robot joue si c'est son tour (pas en pause)
        if (game.getStatus().isOver) scheduleEndScreen(game);
    },
});

/* ---------- Fin de partie ---------- */

let currentSettings = null; // paramètres de la partie en cours (pour l'écran de résultat)
let endTimer = null;
let endScheduledFor = null; // partie dont l'écran de résultat est déjà prévu (jamais deux fois)

/** Affiche le résultat de la partie terminée, après un court délai (sauf si une autre partie a commencé). */
function scheduleEndScreen(game) {
    if (endScheduledFor === game) return;
    endScheduledFor = game;
    endTimer = setTimeout(() => {
        if (boardController.getGame() === game) showResult(game);
    }, END_SCREEN_DELAY_MS);
}

function showResult(game) {
    renderResult(createResult(game, currentSettings));
    showScreen('end');
}

function cancelEndScreen() {
    clearTimeout(endTimer);
    endTimer = null;
    endScheduledFor = null;
}

/* ---------- Pause / reprise ---------- */

/**
 * Pause : la recherche du robot est annulée (son résultat éventuel sera ignoré).
 * Reprise : même position ; si c'est au robot, il relance une recherche (via onUpdate → robot.update()).
 */
function togglePause() {
    const game = boardController.getGame();
    if (!game) return;
    if (game.isPaused()) {
        game.resume();
    } else {
        if (!game.pause()) return; // partie terminée : pas de pause
        robot.cancel();
    }
    boardController.refresh(); // sélection effacée, panneaux, boutons, robot.update()
}

function refreshPanels() {
    const game = boardController.getGame();
    if (game) renderGamePanels(game, robot.getInfo());
}

/* ---------- Écrans ---------- */

/** Associe une action au clic sur l'élément d'identifiant donné. */
function onClick(id, action) {
    document.getElementById(id).addEventListener('click', action);
}

/** Ouvre la configuration en présélectionnant les derniers choix. */
function openConfig() {
    fillConfigForm(configForm, getSettings());
    showScreen('config');
}

/**
 * Démarre une partie avec les paramètres enregistrés : nouvelle partie Chess.js, échiquier orienté,
 * robot réglé sur le niveau choisi. Si le joueur a les Noirs, le robot joue aussitôt le premier coup.
 * @param {string} [fen] position de départ (uniquement pour les tests), sinon position initiale
 */
function startGame(fen) {
    const settings = getSettings();
    const game = new ChessGame({ playerColor: settings.playerColor, fen });
    currentSettings = settings;
    cancelEndScreen(); // un écran de résultat prévu pour l'ancienne partie ne s'affichera pas
    ensureEngine();
    renderGameHeader(settings);
    renderBoard(boardElement, settings.playerColor);
    robot.start(game, settings.difficulty);
    boardController.start(game); // → onUpdate → robot.update()
    showScreen('game');
}

function bindEvents() {
    // Menu principal
    onClick('btn-new-game', openConfig);
    onClick('btn-quit', () => showScreen('quit'));

    // Écran « Au revoir »
    onClick('btn-quit-back', () => showScreen('menu'));

    // Configuration : « Commencer » est le bouton d'envoi du formulaire
    onClick('btn-config-back', () => showScreen('menu'));
    configForm.addEventListener('submit', (event) => {
        event.preventDefault();
        setSettings(readConfigForm(configForm));
        startGame();
    });

    // Partie : pause / reprise (bouton de l'en-tête ou bouton du voile)
    onClick('btn-pause', togglePause);
    onClick('btn-resume', togglePause);

    // Partie : confirmation d'abandon (dialogue natif <dialog>, Échap = Annuler)
    onClick('btn-abandon', () => abandonDialog.showModal());
    onClick('btn-abandon-cancel', () => abandonDialog.close());
    onClick('btn-abandon-confirm', () => {
        const game = boardController.getGame();
        abandonDialog.close();
        if (!game?.resign()) return; // partie déjà terminée entre-temps : son résultat s'affiche
        robot.stop();                // aucun coup du robot après l'abandon, même si sa réflexion se termine
        cancelEndScreen();
        endScheduledFor = game;
        showResult(game);
    });

    // Fin de partie
    onClick('btn-restart', () => startGame());
    onClick('btn-end-menu', () => showScreen('menu'));
}

/**
 * Accès réservé aux tests automatisés, activé uniquement avec l'adresse « ?test ».
 * Permet de partir d'une position précise, de désactiver le robot pour jouer l'adversaire
 * à la main (tests des règles), de lire l'état du robot et de provoquer une vraie panne
 * du moteur (arrêt du Worker). Inactif en utilisation normale.
 */
function exposeTestHooks() {
    if (!new URLSearchParams(window.location.search).has('test')) {
        return;
    }
    window.chessbotTest = {
        startFromFen: (fen) => startGame(fen),
        playOpponentMove: (move) => boardController.playOpponentMove(move),
        fen: () => boardController.getGame()?.chess.fen(),
        setRobotEnabled: (value) => {
            robot.setEnabled(value);
            refreshPanels();
            if (value) robot.update();
        },
        robotInfo: () => robot.getInfo(),
        engineOptions: () => engine && Object.fromEntries(engine.options),
        breakEngine: () => engine?.terminate(),
    };
}

function init() {
    document.getElementById('app-version').textContent = APP_VERSION;
    bindEvents();
    exposeTestHooks();
    showScreen('menu');
    ensureEngine(); // chargement du moteur en arrière-plan dès l'ouverture
}

init();
