/**
 * Tests du robot (js/ai/robot.js) : quand il joue, quand il ne doit pas jouer, vérification
 * du coup par Chess.js, protections contre les résultats périmés, pannes et délais.
 * Le moteur est un vrai EngineClient branché sur un faux Worker scriptable.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ChessGame } from '../js/game/game.js';
import { EngineClient } from '../js/ai/engine.js';
import { createRobot } from '../js/ai/robot.js';
import { FakeWorker } from './helpers/workers.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Monte un robot sur une partie, avec un faux moteur au comportement choisi. */
function setup({ playerColor = 'b', fen, difficulty = 'medium', worker = {}, initTimeoutMs, limits } = {}) {
    const fake = new FakeWorker(worker);
    const engine = new EngineClient({ createWorker: () => fake, initTimeoutMs });
    const game = new ChessGame({ playerColor, fen });
    const played = [];
    let changes = 0;
    const robot = createRobot({
        getEngine: () => engine.init().then(() => engine),
        // Comme l'application : on joue le coup, puis on prévient le robot (onUpdate → robot.update()).
        playMove: (move) => {
            const ok = Boolean(game.play(move));
            played.push({ ...move, ok });
            robot.update();
            return ok;
        },
        onChange: () => { changes += 1; },
        random: () => 0,
        limits: limits ?? { stopAfterMs: 200, giveUpAfterMs: 300 },
    });
    robot.start(game, difficulty);
    return { fake, engine, game, robot, played, changes: () => changes };
}

describe('Quand le robot joue', () => {
    test('joueur Noirs : le robot (Blancs) joue le premier coup automatiquement', async () => {
        const { robot, played, game } = setup({ worker: { bestmove: 'e2e4' } });
        robot.update();
        assert.equal(robot.getInfo().thinking, true, 'réflexion en cours');
        await sleep(60);
        assert.deepEqual(played, [{ from: 'e2', to: 'e4', promotion: undefined, ok: true }]);
        assert.equal(robot.getInfo().thinking, false);
        assert.equal(game.isPlayerTurn(), true, 'c\'est ensuite au joueur');
        assert.equal(robot.getInfo().last.source, 'bestmove');
    });

    test('joueur Blancs : le robot ne joue qu\'après le coup du joueur', async () => {
        const { robot, played, game } = setup({ playerColor: 'w', worker: { bestmove: 'e7e5' } });
        robot.update();
        await sleep(40);
        assert.equal(played.length, 0, 'pas de coup au tour du joueur');
        game.playPlayerMove({ from: 'e2', to: 'e4' });
        robot.update();
        await sleep(60);
        assert.deepEqual(played.map((m) => m.to), ['e5']);
    });

    test('le niveau choisi est transmis au moteur (Skill Level et temps de recherche)', async () => {
        for (const [difficulty, skill, movetime] of [['easy', 0, 300], ['medium', 6, 1000], ['hard', 20, 3000]]) {
            const { robot, fake } = setup({ difficulty, worker: { bestmove: 'e2e4' } });
            robot.update();
            await sleep(40);
            assert.ok(fake.sent.includes(`setoption name Skill Level value ${skill}`), difficulty);
            assert.ok(fake.sent.includes(`go movetime ${movetime}`), difficulty);
        }
    });

    test('une seule recherche à la fois, même si update() est appelé plusieurs fois', async () => {
        const { robot, fake, played } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 30 } });
        robot.update();
        robot.update();
        robot.update();
        await sleep(80);
        assert.equal(fake.sent.filter((l) => l.startsWith('go')).length, 1);
        assert.equal(played.length, 1, 'jamais deux coups consécutifs');
    });

    test('promotion proposée par le moteur (e2e1q) appliquée avec la bonne pièce', async () => {
        const { robot, game } = setup({ playerColor: 'w', fen: '4k3/8/8/8/8/8/4p3/K7 b - - 0 1', worker: { bestmove: 'e2e1q' } });
        robot.update();
        await sleep(60);
        assert.equal(game.chess.get('e1')?.type, 'q');
    });
});

describe('Quand le robot ne doit pas jouer', () => {
    test('partie terminée (mat) : aucune recherche', async () => {
        // Le robot (Blancs) est mat : il ne doit rien demander au moteur.
        const { robot, fake, played } = setup({ fen: '4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1' });
        robot.update();
        await sleep(40);
        assert.equal(fake.sent.some((l) => l.startsWith('go')), false);
        assert.equal(played.length, 0);
    });

    test('abandon pendant la réflexion : le coup trouvé n\'est jamais joué', async () => {
        const { robot, played, game } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 50 } });
        robot.update();
        robot.stop();
        await sleep(120);
        assert.equal(played.length, 0);
        assert.equal(game.chess.history().length, 0);
        assert.equal(robot.getInfo().thinking, false);
    });

    test('nouvelle partie pendant la réflexion : le résultat de l\'ancienne partie est ignoré', async () => {
        const { robot, played, game } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 50 } });
        robot.update();
        const newGame = new ChessGame({ playerColor: 'w' }); // nouvelle partie, joueur Blancs
        robot.start(newGame, 'medium');
        robot.update();
        await sleep(120);
        assert.equal(played.length, 0);
        assert.equal(game.chess.history().length, 0, 'ancienne partie intacte');
        assert.equal(newGame.chess.history().length, 0, 'nouvelle partie intacte');
    });

    test('position modifiée pendant la réflexion : résultat périmé ignoré, robot débloqué', async () => {
        const { robot, played, game } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 50 } });
        robot.update();
        game.play({ from: 'd2', to: 'd4' }); // la position change (ex. coup joué par un autre chemin)
        await sleep(120);
        assert.equal(played.length, 0);
        assert.equal(robot.getInfo().thinking, false, 'jamais bloqué en réflexion');
    });

    test('robot désactivé (mode test) : aucune recherche', async () => {
        const { robot, fake } = setup();
        robot.setEnabled(false);
        robot.update();
        await sleep(40);
        assert.equal(fake.sent.some((l) => l.startsWith('go')), false);
    });
});

describe('Vérification du coup et pannes', () => {
    test('coup illégal proposé (e2e5) : refusé par Chess.js, coup légal de secours joué', async () => {
        const { robot, played, game } = setup({ worker: { bestmove: 'e2e5' } });
        robot.update();
        await sleep(60);
        assert.equal(played.length, 1);
        assert.equal(played[0].ok, true, 'le coup joué est légal');
        assert.notDeepEqual([played[0].from, played[0].to], ['e2', 'e5']);
        assert.equal(robot.getInfo().last.source, 'fallback');
        assert.equal(game.chess.history().length, 1);
    });

    test('moteur muet à l\'initialisation : coup de secours, erreur signalée, partie non bloquée', async () => {
        const { robot, played, game } = setup({ worker: { silent: true }, initTimeoutMs: 50 });
        robot.update();
        await sleep(150);
        assert.equal(played.length, 1);
        assert.equal(played[0].ok, true);
        assert.match(robot.getInfo().engineError, /n'a pas répondu/);
        assert.equal(game.isPlayerTurn(), true);
    });

    test('moteur encore muet (initialisation de 10 s) : le délai global de réflexion s\'applique quand même', async () => {
        const { robot, played } = setup({
            worker: { silent: true }, initTimeoutMs: 10000, limits: { stopAfterMs: 100, giveUpAfterMs: 200 },
        });
        robot.update();
        await sleep(500);
        assert.equal(played.length, 1, 'coup joué sans attendre les 10 s d\'initialisation');
        assert.equal(played[0].ok, true);
        assert.equal(robot.getInfo().last.source, 'fallback');
        assert.ok(robot.getInfo().last.elapsedMs < 400, `${robot.getInfo().last.elapsedMs} ms`);
    });

    test('moteur qui ne répond pas à « go » : la main est rendue avant la limite, coup légal joué', async () => {
        const started = Date.now();
        const { robot, played } = setup({ worker: { bestmove: null }, limits: { stopAfterMs: 100, giveUpAfterMs: 200 } });
        robot.update();
        await sleep(350);
        assert.equal(played.length, 1);
        assert.equal(played[0].ok, true);
        assert.ok(robot.getInfo().last.elapsedMs <= 250, `${robot.getInfo().last.elapsedMs} ms`);
        assert.ok(Date.now() - started < 400);
    });

    test('Worker qui plante pendant la recherche : coup de secours, le robot ne reste pas bloqué', async () => {
        const { robot, played, fake, game } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 200 } });
        robot.update();
        await sleep(40);
        fake.crash('erreur interne du moteur');
        await sleep(60);
        assert.equal(played.length, 1, 'un coup a été joué malgré la panne');
        assert.equal(played[0].ok, true);
        assert.equal(robot.getInfo().last.source, 'fallback');
        assert.equal(robot.getInfo().thinking, false);
        assert.equal(game.isPlayerTurn(), true);
    });

    test('délai atteint mais coup déjà annoncé (pv) : ce meilleur coup est joué', async () => {
        const { robot, played } = setup({
            worker: { bestmove: null, pvBeforeBestmove: ['info depth 9 score cp 30 pv d2d4 d7d5'] },
            limits: { stopAfterMs: 50, giveUpAfterMs: 100 },
        });
        robot.update();
        await sleep(200);
        assert.deepEqual(played.map((m) => `${m.from}${m.to}`), ['d2d4']);
        assert.equal(robot.getInfo().last.source, 'timeout-pv');
    });

    test('l\'interface est prévenue du début et de la fin de la réflexion (statut)', async () => {
        const { robot, changes } = setup({ worker: { bestmove: 'e2e4' } });
        const before = changes();
        robot.update();
        assert.equal(changes(), before + 1, 'début de réflexion signalé');
        await sleep(60);
        assert.equal(robot.getInfo().thinking, false);
    });
});

describe('Pause, reprise, abandon et redémarrage (phase 7)', () => {
    test('pause pendant la réflexion : le coup trouvé n\'est pas joué ; reprise : une nouvelle recherche, un seul coup', async () => {
        const { robot, played, game, fake } = setup({ worker: { bestmove: 'e2e4', goDelayMs: 60 } });
        robot.update();
        assert.equal(robot.getInfo().thinking, true);
        game.pause();      // comme main.js : pause de la partie…
        robot.cancel();    // …et annulation de la recherche
        await sleep(150);
        assert.equal(played.length, 0, 'aucun coup pendant la pause');
        assert.equal(robot.getInfo().thinking, false);
        robot.update();    // un update pendant la pause ne relance rien
        await sleep(30);
        assert.equal(fake.sent.filter((l) => l.startsWith('go')).length, 1, 'pas de recherche pendant la pause');
        game.resume();
        robot.update();    // reprise : c'est toujours au robot
        await sleep(150);
        assert.equal(fake.sent.filter((l) => l.startsWith('go')).length, 2, 'recherche relancée à la reprise');
        assert.equal(played.length, 1, 'un seul coup, pas de double coup');
        assert.equal(game.chess.history().length, 1);
    });

    test('pause au tour du joueur : la reprise ne déclenche aucune recherche', async () => {
        const { robot, game, fake } = setup({ playerColor: 'w' });
        game.pause();
        robot.update();
        game.resume();
        robot.update();
        await sleep(40);
        assert.equal(fake.sent.some((l) => l.startsWith('go')), false);
    });

    test('abandon (resign) : aucune recherche ensuite, même si update() est appelé', async () => {
        const { robot, game, fake, played } = setup();
        game.resign();
        robot.update();
        await sleep(40);
        assert.equal(fake.sent.some((l) => l.startsWith('go')), false);
        assert.equal(played.length, 0);
    });

    test('après le mat donné par le robot : aucune recherche inutile', async () => {
        // Robot Noirs : Ta8-a1# termine la partie.
        const { robot, fake, game } = setup({ playerColor: 'w', fen: 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', worker: { bestmove: 'a8a1' } });
        robot.update();
        await sleep(80);
        assert.equal(game.getStatus().reason, 'checkmate');
        robot.update();
        await sleep(40);
        assert.equal(fake.sent.filter((l) => l.startsWith('go')).length, 1, 'une seule recherche : celle du coup de mat');
    });

    test('redémarrage : start() efface l\'état du robot (réflexion, dernier coup)', async () => {
        const { robot } = setup({ worker: { bestmove: 'e2e4' } });
        robot.update();
        await sleep(60);
        assert.ok(robot.getInfo().last);
        robot.start(new ChessGame({ playerColor: 'w' }), 'hard');
        assert.equal(robot.getInfo().last, null);
        assert.equal(robot.getInfo().thinking, false);
        assert.deepEqual(robot.getInfo().level, { skillLevel: 20, movetime: 3000 });
    });
});
