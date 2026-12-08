/**
 * Phase 7 : pause, reprise et abandon dans la partie (js/game/game.js), résultat de chaque fin
 * de partie (js/game/result.js) et statut correspondant (js/game/status.js).
 * Toutes les fins de partie sont obtenues en jouant de vrais coups avec Chess.js.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ChessGame } from '../js/game/game.js';
import { createResult } from '../js/game/result.js';
import { getStatusInfo } from '../js/game/status.js';
import { getHistoryRows } from '../js/game/history.js';
import { getCaptures } from '../js/game/material.js';

const WHITE_MEDIUM = { playerColor: 'w', difficulty: 'medium' };
const BLACK_HARD = { playerColor: 'b', difficulty: 'hard' };

/** Joue des coups « e2e4 » quel que soit le camp (le robot est simulé par game.play). */
function playAll(game, moves) {
    for (const lan of moves) {
        assert.ok(game.play({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] }), lan);
    }
    return game;
}

describe('Pause et reprise', () => {
    test('en pause : plus aucun coup, ni du joueur ni de l\'adversaire', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.pause(), true);
        assert.equal(game.isPaused(), true);
        assert.equal(game.isPlayerTurn(), false);
        assert.equal(game.canSelect('e2'), false, 'sélection bloquée');
        assert.equal(game.playPlayerMove({ from: 'e2', to: 'e4' }), null, 'coup du joueur refusé');
        assert.equal(game.play({ from: 'e2', to: 'e4' }), null, 'tout coup refusé');
        assert.equal(game.chess.history().length, 0);
    });

    test('la pause conserve position, historique et captures ; la reprise rend la main au même joueur', () => {
        const game = playAll(new ChessGame({ playerColor: 'w' }), ['e2e4', 'd7d5', 'e4d5', 'd8d5']);
        const fen = game.chess.fen();
        const history = JSON.stringify(getHistoryRows(game.chess));
        const captures = JSON.stringify(getCaptures(game.chess));
        game.pause();
        game.play({ from: 'b1', to: 'c3' }); // refusé
        game.resume();
        assert.equal(game.chess.fen(), fen);
        assert.equal(JSON.stringify(getHistoryRows(game.chess)), history);
        assert.equal(JSON.stringify(getCaptures(game.chess)), captures);
        assert.equal(game.isPlayerTurn(), true);
        assert.ok(game.playPlayerMove({ from: 'b1', to: 'c3' }), 'la partie continue normalement');
    });

    test('pause impossible quand la partie est terminée', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1' }); // mat
        assert.equal(game.pause(), false);
        assert.equal(game.isPaused(), false);
    });

    test('statut en pause : « Partie en pause », même si le robot avait la main', () => {
        const game = playAll(new ChessGame({ playerColor: 'w' }), ['e2e4']);
        game.pause();
        const info = getStatusInfo(game, { thinking: false });
        assert.equal(info.state, 'paused');
        assert.equal(info.text, 'Partie en pause');
        assert.match(info.detail, /Reprendre/);
    });
});

describe('Abandon', () => {
    test('abandon : partie terminée, le robot gagne, plus aucun coup', () => {
        const game = playAll(new ChessGame({ playerColor: 'w' }), ['e2e4', 'e7e5']);
        assert.equal(game.resign(), true);
        assert.deepEqual(game.getStatus(), { isOver: true, reason: 'resignation', winner: 'b' });
        assert.equal(game.play({ from: 'g1', to: 'f3' }), null);
        assert.equal(game.pause(), false, 'pas de pause après la fin');
        assert.equal(getStatusInfo(game).text, 'Partie terminée : abandon du joueur');
    });

    test('abandon pendant une pause : accepté, la pause est levée', () => {
        const game = new ChessGame({ playerColor: 'b' });
        game.pause();
        assert.equal(game.resign(), true);
        assert.equal(game.isPaused(), false);
        assert.equal(game.getStatus().winner, 'w');
    });

    test('abandon refusé si la partie est déjà terminée (mat)', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1' });
        assert.equal(game.resign(), false);
        assert.equal(game.getStatus().reason, 'checkmate');
    });
});

describe('Résultat de chaque fin de partie (point de vue du joueur)', () => {
    test('victoire du joueur par mat (Blancs) : VICTOIRE, 1 – 0', () => {
        const game = playAll(new ChessGame({ playerColor: 'w', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1' }), ['d1d8']);
        assert.deepEqual(createResult(game, WHITE_MEDIUM), {
            outcome: 'victory', reasonCode: 'checkmate', reason: 'Échec et mat', winnerLine: 'Vous avez battu le robot',
            score: '1 – 0', levelLine: 'Moyen · vous jouiez les Blancs',
        });
    });

    test('victoire du joueur par mat (Noirs) : VICTOIRE, 0 – 1', () => {
        const game = playAll(new ChessGame({ playerColor: 'b', fen: 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1' }), ['a8a1']);
        const result = createResult(game, BLACK_HARD);
        assert.equal(result.outcome, 'victory');
        assert.equal(result.score, '0 – 1');
    });

    test('victoire du robot par mat : DÉFAITE (mat du berger contre le joueur Noirs)', () => {
        const game = playAll(new ChessGame({ playerColor: 'b' }), ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
        const result = createResult(game, BLACK_HARD);
        assert.equal(result.outcome, 'defeat');
        assert.equal(result.reason, 'Échec et mat');
        assert.equal(result.winnerLine, 'Le robot a gagné');
        assert.equal(result.score, '1 – 0');
    });

    test('pat : MATCH NUL, ½ – ½', () => {
        const game = playAll(new ChessGame({ playerColor: 'w', fen: '7k/8/5QK1/8/8/8/8/8 w - - 0 1' }), ['f6f7']);
        const result = createResult(game, WHITE_MEDIUM);
        assert.deepEqual([result.outcome, result.reason, result.score, result.winnerLine],
            ['draw', 'Pat', '½ – ½', 'Aucun gagnant']);
    });

    test('matériel insuffisant : MATCH NUL (la dernière pièce est prise)', () => {
        const game = playAll(new ChessGame({ playerColor: 'w', fen: '8/8/8/8/8/2r5/1K6/7k w - - 0 1' }), ['b2c3']); // roi contre roi
        assert.deepEqual([createResult(game, WHITE_MEDIUM).outcome, createResult(game, WHITE_MEDIUM).reason],
            ['draw', 'Matériel insuffisant']);
    });

    test('répétition de position : MATCH NUL', () => {
        const game = playAll(new ChessGame({ playerColor: 'w' }),
            ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
        assert.equal(createResult(game, WHITE_MEDIUM).reason, 'Répétition de position');
    });

    test('règle des 50 coups : MATCH NUL', () => {
        const game = playAll(new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 99 80' }), ['a1a2']);
        const result = createResult(game, WHITE_MEDIUM);
        assert.deepEqual([result.outcome, result.reason], ['draw', 'Règle des 50 coups']);
    });

    test('abandon du joueur Noirs : DÉFAITE, 1 – 0', () => {
        const game = new ChessGame({ playerColor: 'b' });
        game.resign();
        const result = createResult(game, BLACK_HARD);
        assert.deepEqual([result.outcome, result.reason, result.score], ['defeat', 'Abandon du joueur', '1 – 0']);
    });

    test('partie non terminée : pas de résultat', () => {
        assert.throws(() => createResult(new ChessGame({ playerColor: 'w' }), WHITE_MEDIUM), /pas terminée/);
    });
});
