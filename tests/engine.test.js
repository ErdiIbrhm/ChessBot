/**
 * Tests du client UCI (js/ai/engine.js).
 *
 * 1. Avec le VRAI Stockfish embarqué (lancé dans Node) : initialisation, options annoncées,
 *    réglage du niveau, coup proposé légal, temps de réponse.
 * 2. Avec un faux Worker : cas difficiles à provoquer avec le vrai moteur (moteur muet,
 *    réponse tardive, erreur, option inexistante).
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js/chess.js';
import { EngineClient, EngineError } from '../js/ai/engine.js';
import { FakeWorker, startRealEngine } from './helpers/workers.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const isLegal = (fen, uci) => new Chess(fen).moves({ verbose: true }).some((m) => m.lan === uci);
const LIMITS = { stopAfterMs: 4300, giveUpAfterMs: 4800 };

describe('Avec le vrai moteur Stockfish 19 Lite (Node)', () => {
    let real;
    const engine = new EngineClient({ createWorker: () => (real = startRealEngine()) });
    after(() => real?.terminate());

    test('initialisation : nom du moteur, uciok puis readyok', async () => {
        const name = await engine.init();
        assert.match(name, /^Stockfish 19/);
        assert.equal(engine.failed, false);
    });

    test('un second init() ne relance pas le moteur', async () => {
        const first = real;
        await engine.init();
        assert.equal(real, first);
    });

    test('options réellement annoncées : Skill Level 0–20, UCI_Elo 1320–3190, Threads limité à 1', () => {
        assert.deepEqual(engine.options.get('Skill Level'), { type: 'spin', default: '20', min: 0, max: 20 });
        assert.equal(engine.options.get('UCI_Elo').min, 1320);
        assert.equal(engine.options.get('UCI_Elo').max, 3190);
        assert.equal(engine.options.get('Threads').max, 1);
        assert.equal(engine.hasOption('Contempt'), false, 'option absente de cette version');
    });

    test('réglage du niveau vérifié : valeur hors bornes ou option inconnue refusées', () => {
        assert.doesNotThrow(() => engine.setOption('Skill Level', 0));
        assert.throws(() => engine.setOption('Skill Level', 25), EngineError);
        assert.throws(() => engine.setOption('Contempt', 10), EngineError);
    });

    test('recherche depuis la position initiale : coup légal, dans le temps demandé', async () => {
        await engine.newGame();
        engine.setOption('Skill Level', 20);
        const result = await engine.search({ fen: START, movetime: 300, ...LIMITS });
        assert.equal(result.source, 'bestmove');
        assert.ok(isLegal(START, result.move), result.move);
        assert.ok(result.elapsedMs < 2000, `${result.elapsedMs} ms`);
    });

    test('trouve le mat en un coup (Td1-d8#) au niveau maximal', async () => {
        const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
        engine.setOption('Skill Level', 20);
        const result = await engine.search({ fen, movetime: 500, ...LIMITS });
        assert.equal(result.move, 'd1d8');
    });

    test('promotion : le coup UCI contient la pièce (ex. e7e8q)', async () => {
        const fen = '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1';
        const result = await engine.search({ fen, movetime: 300, ...LIMITS });
        assert.match(result.move, /^e7e8[qrbn]$/);
        assert.ok(isLegal(fen, result.move));
    });

    test('position sans coup possible (mat) : le moteur répond « (none) », traduit par null', async () => {
        const fen = '4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1';
        const result = await engine.search({ fen, movetime: 200, ...LIMITS });
        assert.equal(result.move, null);
    });

    test('annulation : la recherche se termine « cancelled », la suivante reçoit bien sa propre réponse', async () => {
        const pending = engine.search({ fen: START, movetime: 3000, ...LIMITS });
        engine.cancelSearch();
        assert.equal((await pending).source, 'cancelled');
        const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
        const next = await engine.search({ fen, movetime: 300, ...LIMITS });
        assert.equal(next.move, 'd1d8', 'la réponse tardive de la recherche annulée n\'a pas été prise');
    });
});

describe('Avec un faux Worker (cas limites)', () => {
    test('communication UCI : uci, isready, puis position + go movetime', async () => {
        const fake = new FakeWorker();
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        await engine.search({ fen: START, movetime: 300, ...LIMITS });
        assert.deepEqual(fake.sent, ['uci', 'isready', `position fen ${START}`, 'go movetime 300']);
    });

    test('moteur muet à l\'initialisation : échec après le délai, moteur marqué en panne', async () => {
        const fake = new FakeWorker({ silent: true });
        const engine = new EngineClient({ createWorker: () => fake, initTimeoutMs: 50 });
        await assert.rejects(engine.init(), /n'a pas répondu/);
        assert.equal(engine.failed, true);
        await assert.rejects(engine.search({ fen: START, movetime: 10, ...LIMITS }), /indisponible/);
    });

    test('erreur du Worker (fichier introuvable) : init rejeté', async () => {
        const fake = new FakeWorker({ silent: true });
        const engine = new EngineClient({ createWorker: () => fake });
        const init = engine.init();
        fake.crash('404');
        await assert.rejects(init, /404/);
        assert.equal(engine.failed, true);
    });

    test('création du Worker impossible : erreur claire', async () => {
        const engine = new EngineClient({ createWorker: () => { throw new Error('Worker non supporté'); } });
        await assert.rejects(engine.init(), /Worker non supporté/);
    });

    test('délai : « stop » envoyé, puis meilleur coup annoncé (pv) si le moteur reste muet', async () => {
        const fake = new FakeWorker({ bestmove: null, pvBeforeBestmove: ['info depth 8 score cp 20 pv d7d5 e4d5'] });
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        const result = await engine.search({ fen: START, movetime: 1000, stopAfterMs: 30, giveUpAfterMs: 80 });
        assert.ok(fake.sent.includes('stop'));
        assert.equal(result.source, 'timeout-pv');
        assert.equal(result.move, 'd7d5');
        assert.ok(result.elapsedMs < 200);
    });

    test('délai sans aucun coup annoncé : la main est rendue quand même (move = null)', async () => {
        const fake = new FakeWorker({ bestmove: null });
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        const result = await engine.search({ fen: START, movetime: 1000, stopAfterMs: 20, giveUpAfterMs: 50 });
        assert.deepEqual([result.move, result.source], [null, 'timeout']);
    });

    test('réponse tardive après expiration : ignorée, et attribuée à la bonne recherche', async () => {
        const fake = new FakeWorker({ goDelayMs: 120, answerStop: false, bestmove: 'a7a6' });
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        const first = await engine.search({ fen: START, movetime: 1000, stopAfterMs: 20, giveUpAfterMs: 40 });
        assert.equal(first.source, 'timeout');
        fake.behaviour.bestmove = 'h7h6';
        fake.behaviour.goDelayMs = 200;
        const second = engine.search({ fen: START, movetime: 1000, stopAfterMs: 1000, giveUpAfterMs: 2000 });
        // La réponse tardive « a7a6 » de la 1re recherche arrive pendant la 2e : elle ne doit pas lui être donnée.
        assert.equal((await second).move, 'h7h6');
    });

    test('plantage du Worker pendant une recherche : la recherche se termine sans coup, moteur en panne', async () => {
        const fake = new FakeWorker({ goDelayMs: 1000 });
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        const pending = engine.search({ fen: START, movetime: 1000, ...LIMITS });
        fake.crash('erreur interne');
        const result = await pending;
        assert.equal(result.move, null);
        assert.equal(engine.failed, true);
    });

    test('arrêt du moteur pendant une recherche : la recherche se termine, plus aucune commande envoyée', async () => {
        const fake = new FakeWorker({ goDelayMs: 1000 });
        const engine = new EngineClient({ createWorker: () => fake });
        await engine.init();
        const pending = engine.search({ fen: START, movetime: 1000, ...LIMITS });
        engine.terminate();
        assert.equal((await pending).source, 'cancelled');
        assert.equal(fake.terminated, true);
        const count = fake.sent.length;
        engine.setOption('Skill Level', 5);
        assert.equal(fake.sent.length, count);
    });
});
