/**
 * Tests de l'historique (notation française longue), des pièces capturées, de l'avantage
 * matériel et du statut : js/game/notation.js, history.js, material.js, status.js.
 *
 * Les coups sont réellement joués avec Chess.js (via ChessGame) sur des positions réelles ;
 * les résultats attendus sont ceux de la partie, pas des valeurs recopiées du code.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ChessGame } from '../js/game/game.js';
import { formatMove } from '../js/game/notation.js';
import { getHistoryRows } from '../js/game/history.js';
import { getCaptures, getMaterialBalance, materialValue, PIECE_VALUES } from '../js/game/material.js';
import { getStatusInfo, STATUS_DETAILS } from '../js/game/status.js';

/** Joue une suite de coups (format « e2e4 », « e7e8q »), quel que soit le camp. */
function playAll(game, moves) {
    for (const lan of moves) {
        const played = game.play({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] });
        assert.ok(played, `coup légal attendu : ${lan}`);
    }
    return game;
}
const newGame = (fen, playerColor = 'w') => new ChessGame({ playerColor, fen });
const lastNotation = (game) => formatMove(game.chess.history({ verbose: true }).at(-1));

describe('Historique : organisation par tour', () => {
    test('aucun coup au début', () => {
        assert.deepEqual(getHistoryRows(newGame().chess), []);
    });

    test('un coup : tour 1 incomplet, aucun coup noir inventé', () => {
        const game = playAll(newGame(), ['e2e4']);
        assert.deepEqual(getHistoryRows(game.chess), [{ number: 1, white: 'e2-e4', black: null }]);
    });

    test('plusieurs coups : alternance Blancs/Noirs, numérotation, dernier tour incomplet', () => {
        const game = playAll(newGame(), ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
        assert.deepEqual(getHistoryRows(game.chess), [
            { number: 1, white: 'e2-e4', black: 'e7-e5' },
            { number: 2, white: 'Cg1-f3', black: 'Cb8-c6' },
            { number: 3, white: 'Ff1-c4', black: null },
        ]);
    });

    test('cohérence avec Chess.js : même nombre de coups, même ordre, mêmes cases', () => {
        const game = playAll(newGame(), ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'd1c2']);
        const rows = getHistoryRows(game.chess);
        const flat = rows.flatMap((r) => [r.white, r.black]).filter(Boolean);
        const chessMoves = game.chess.history({ verbose: true });
        assert.equal(flat.length, chessMoves.length);
        chessMoves.forEach((move, i) => {
            assert.ok(flat[i].includes(move.from) && flat[i].includes(move.to), `${flat[i]} ↔ ${move.lan}`);
        });
    });

    test('partie commencée avec les Noirs au trait : le tour commence par « … » côté Blancs', () => {
        const game = playAll(newGame('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'), ['d7d5', 'e5d6']);
        assert.deepEqual(getHistoryRows(game.chess), [
            { number: 1, white: null, black: 'd7-d5' },
            { number: 2, white: 'e5xd6 e.p.', black: null },
        ]);
    });

    test('numéro de tour repris de la position (FEN au 40e coup)', () => {
        const game = playAll(newGame('4k3/8/8/8/8/8/8/R3K3 w - - 0 40'), ['a1a7', 'e8f8']);
        assert.deepEqual(getHistoryRows(game.chess), [{ number: 40, white: 'Ta1-a7', black: 'Re8-f8' }]);
    });
});

describe('Notation française longue', () => {
    test('pion, cavalier, fou, dame, roi : lettre française + départ + arrivée', () => {
        const game = playAll(newGame(), ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'd1e2', 'e8d7', 'e1f1']);
        const rows = getHistoryRows(game.chess);
        assert.deepEqual(rows.map((r) => [r.white, r.black]), [
            ['e2-e4', 'e7-e5'], ['Cg1-f3', 'd7-d6'], ['Ff1-c4', 'Fc8-g4'], ['Dd1-e2', 'Re8-d7'], ['Re1-f1', null],
        ]);
    });

    test('tour : T', () => {
        assert.equal(lastNotation(playAll(newGame('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), ['a1a5'])), 'Ta1-a5');
    });

    test('capture : « x » à la place du tiret', () => {
        assert.equal(lastNotation(playAll(newGame(), ['e2e4', 'd7d5', 'e4d5'])), 'e4xd5');
    });

    test('capture avec échec : Fc4xf7+', () => {
        assert.equal(lastNotation(playAll(newGame(), ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'c4f7'])), 'Fc4xf7+');
    });

    test('échec et mat : « # » (mat du berger)', () => {
        const game = playAll(newGame(), ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
        assert.equal(lastNotation(game), 'Dh5xf7#');
    });

    test('petit roque O-O et grand roque O-O-O (Blancs et Noirs)', () => {
        const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
        assert.equal(lastNotation(playAll(newGame(fen), ['e1g1'])), 'O-O');
        assert.equal(lastNotation(playAll(newGame(fen), ['e1c1'])), 'O-O-O');
        assert.equal(lastNotation(playAll(newGame(fen), ['e1g1', 'e8c8'])), 'O-O-O');
    });

    test('promotion : e7-e8=D, et chaque pièce avec sa lettre', () => {
        const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
        assert.equal(lastNotation(playAll(newGame(fen), ['e7e8q'])), 'e7-e8=D');
        assert.equal(lastNotation(playAll(newGame(fen), ['e7e8r'])), 'e7-e8=T');
        assert.equal(lastNotation(playAll(newGame(fen), ['e7e8b'])), 'e7-e8=F');
        assert.equal(lastNotation(playAll(newGame(fen), ['e7e8n'])), 'e7-e8=C');
    });

    test('promotion avec capture : e7xd8=C', () => {
        assert.equal(lastNotation(playAll(newGame('3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1'), ['e7d8n'])), 'e7xd8=C');
    });

    test('prise en passant : e5xd6 e.p.', () => {
        const game = playAll(newGame('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'), ['d7d5', 'e5d6']);
        assert.equal(lastNotation(game), 'e5xd6 e.p.');
    });
});

describe('Pièces capturées', () => {
    // Le pion e4 prend la pièce noire en d5 : on remplace seulement la pièce.
    for (const [type, name] of [['p', 'pion'], ['n', 'cavalier'], ['b', 'fou'], ['r', 'tour'], ['q', 'dame']]) {
        test(`capture d'un(e) ${name} par les Blancs`, () => {
            const game = playAll(newGame(`4k3/8/8/3${type}4/4P3/8/8/4K3 w - - 0 1`), ['e4d5']);
            assert.deepEqual(getCaptures(game.chess), { w: [type], b: [] });
        });
    }

    test('capture par les Noirs', () => {
        const game = playAll(newGame('4k3/8/8/3p4/4N3/8/8/4K3 b - - 0 1', 'b'), ['d5e4']);
        assert.deepEqual(getCaptures(game.chess), { w: [], b: ['n'] });
    });

    test('aucune capture au début ni après des coups sans prise', () => {
        assert.deepEqual(getCaptures(playAll(newGame(), ['e2e4', 'e7e5']).chess), { w: [], b: [] });
    });

    test('prise en passant : le pion pris est compté', () => {
        const game = playAll(newGame('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'), ['d7d5', 'e5d6']);
        assert.deepEqual(getCaptures(game.chess), { w: ['p'], b: [] });
    });

    test('pièce issue d\'une promotion puis capturée : comptée comme dame', () => {
        // e7xd8=D prend la tour ; le cavalier noir c6 reprend la nouvelle dame.
        const game = playAll(newGame('3r4/4P1k1/2n5/8/8/8/8/4K3 w - - 0 1'), ['e7d8q', 'c6d8']);
        assert.deepEqual(getCaptures(game.chess), { w: ['r'], b: ['q'] });
    });

    test('plusieurs captures des deux côtés, triées de la moins à la plus précieuse', () => {
        // Partie réelle : 1.e4 d5 2.exd5 Dxd5 3.Cc3 Dxg2?? 4.Fxg2
        const game = playAll(newGame(), ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5g2', 'f1g2']);
        assert.deepEqual(getCaptures(game.chess), { w: ['p', 'q'], b: ['p', 'p'] });
    });
});

describe('Avantage matériel (valeurs conventionnelles, pas une évaluation)', () => {
    test('valeurs : pion 1, cavalier 3, fou 3, tour 5, dame 9, roi 0', () => {
        assert.deepEqual(PIECE_VALUES, { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 });
        assert.equal(materialValue(['k']), 0, 'le roi ne compte jamais');
    });

    test('égalité au début et après un échange de pions', () => {
        assert.equal(getMaterialBalance(getCaptures(newGame().chess)), 0);
        // 1.e4 d5 2.exd5 Dxd5 : un pion pris de chaque côté.
        const game = playAll(newGame(), ['e2e4', 'd7d5', 'e4d5', 'd8d5']);
        assert.deepEqual(getCaptures(game.chess), { w: ['p'], b: ['p'] });
        assert.equal(getMaterialBalance(getCaptures(game.chess)), 0);
    });

    test('avantage des Blancs (+1 après la prise d\'un pion)', () => {
        const game = playAll(newGame(), ['e2e4', 'd7d5', 'e4d5']);
        assert.equal(getMaterialBalance(getCaptures(game.chess)), 1);
    });

    test('avantage des Noirs (−3 après la prise d\'un cavalier)', () => {
        const game = playAll(newGame('4k3/8/8/3p4/4N3/8/8/4K3 b - - 0 1', 'b'), ['d5e4']);
        assert.equal(getMaterialBalance(getCaptures(game.chess)), -3);
    });

    test('plusieurs captures : 1.e4 d5 2.exd5 Dxd5 3.Cc3 Dxg2 4.Fxg2 → Blancs +8', () => {
        // Blancs : pion (1) + dame (9) = 10 ; Noirs : 2 pions = 2.
        const game = playAll(newGame(), ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5g2', 'f1g2']);
        assert.equal(getMaterialBalance(getCaptures(game.chess)), 8);
    });

    test('pièce promue capturée : comptée à sa valeur réelle (tour 5 contre dame 9 → −4)', () => {
        const game = playAll(newGame('3r4/4P1k1/2n5/8/8/8/8/4K3 w - - 0 1'), ['e7d8q', 'c6d8']);
        assert.equal(getMaterialBalance(getCaptures(game.chess)), -4);
    });
});

describe('Statut', () => {
    test('début, joueur Blancs : « À votre tour »', () => {
        assert.deepEqual(getStatusInfo(newGame()),
            { state: 'player', thinking: false, check: false, text: 'À votre tour', detail: '' });
    });

    test('tour du robot pendant sa réflexion : « Le robot réfléchit… »', () => {
        const info = getStatusInfo(playAll(newGame(), ['e2e4']), { thinking: true });
        assert.deepEqual(info, { state: 'robot', thinking: true, check: false, text: 'Le robot réfléchit…', detail: '' });
        assert.equal(getStatusInfo(newGame(undefined, 'b'), { thinking: true }).text, 'Le robot réfléchit…',
            'joueur Noirs : le robot réfléchit à son premier coup');
    });

    test('tour du robot sans réflexion en cours : « Tour du robot » (robot désactivé en mode test : précisé)', () => {
        const game = playAll(newGame(), ['e2e4']);
        assert.equal(getStatusInfo(game).text, 'Tour du robot');
        assert.equal(getStatusInfo(game, { enabled: false }).detail, STATUS_DETAILS.robotDisabled);
    });

    test('après une panne du moteur : la précision « coup de secours » est affichée', () => {
        const game = playAll(newGame(), ['e2e4', 'e7e5']);
        const info = getStatusInfo(game, { engineError: 'moteur indisponible' });
        assert.equal(info.text, 'À votre tour');
        assert.equal(info.detail, STATUS_DETAILS.engineFallback);
    });

    test('échec au joueur : « Échec ! À votre tour » (parades possibles)', () => {
        const game = newGame('4k3/8/8/8/8/5B2/3P1P2/r3K3 w - - 0 1');
        assert.deepEqual(getStatusInfo(game),
            { state: 'player', thinking: false, check: true, text: 'Échec ! À votre tour', detail: '' });
        assert.ok(game.chess.moves().length > 0, 'le joueur a des parades');
    });

    test('échec au robot : « Échec ! Le robot réfléchit… »', () => {
        const game = playAll(newGame('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), ['a1a8']);
        const info = getStatusInfo(game, { thinking: true });
        assert.equal(info.text, 'Échec ! Le robot réfléchit…');
        assert.equal(info.check, true);
        assert.equal(getStatusInfo(game).text, 'Échec ! Tour du robot');
    });

    test('échec et mat : partie terminée, vainqueur indiqué', () => {
        const info = getStatusInfo(newGame('4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1'));
        assert.deepEqual(info, { state: 'over', thinking: false, check: true, text: 'Échec et mat — les Noirs gagnent', detail: '' });
        assert.equal(getStatusInfo(newGame('4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1'), { thinking: true }).thinking, false,
            'jamais « réfléchit » en fin de partie');
        const scholar = playAll(newGame(), ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
        assert.equal(getStatusInfo(scholar).text, 'Échec et mat — les Blancs gagnent');
    });

    test('pat', () => {
        const info = getStatusInfo(newGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'b'));
        assert.equal(info.state, 'over');
        assert.equal(info.check, false);
        assert.equal(info.text, 'Partie terminée : pat, match nul');
    });

    test('nulle par matériel insuffisant (roi + fou contre roi)', () => {
        const info = getStatusInfo(newGame('8/8/8/8/8/2B5/k7/K7 b - - 0 1', 'b'));
        assert.equal(info.text, 'Partie terminée : nulle par matériel insuffisant');
    });

    test('nulle par répétition de position', () => {
        const game = playAll(newGame(), ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
        assert.equal(getStatusInfo(game).text, 'Partie terminée : nulle par répétition de position');
    });

    test('nulle par la règle des 50 coups (100 demi-coups sans prise ni coup de pion)', () => {
        const game = playAll(newGame('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'), ['a1a2']);
        assert.equal(getStatusInfo(game).text, 'Partie terminée : nulle par la règle des 50 coups');
    });
});

describe('Partie réelle complète : « partie de l\'Opéra » (Morphy, 1858)', () => {
    // 1.e4 e5 2.Cf3 d6 3.d4 Fg4 4.dxe5 Fxf3 5.Dxf3 dxe5 6.Fc4 Cf6 7.Db3 De7 8.Cc3 c6 9.Fg5 b5
    // 10.Cxb5 cxb5 11.Fxb5+ Cbd7 12.O-O-O Td8 13.Txd7 Txd7 14.Td1 De6 15.Fxd7+ Cxd7 16.Db8+ Cxb8 17.Td8#
    const OPERA = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'c8g4', 'd4e5', 'g4f3', 'd1f3', 'd6e5', 'f1c4', 'g8f6',
        'f3b3', 'd8e7', 'b1c3', 'c7c6', 'c1g5', 'b7b5', 'c3b5', 'c6b5', 'c4b5', 'b8d7', 'e1c1', 'a8d8', 'd1d7', 'd8d7',
        'h1d1', 'e7e6', 'b5d7', 'f6d7', 'b3b8', 'd7b8', 'd1d8'];

    test('historique : 17 tours, notation française longue', () => {
        const rows = getHistoryRows(playAll(newGame(), OPERA).chess);
        assert.equal(rows.length, 17);
        assert.deepEqual(rows[3], { number: 4, white: 'd4xe5', black: 'Fg4xf3' });
        assert.deepEqual(rows[10], { number: 11, white: 'Fc4xb5+', black: 'Cb8-d7' });
        assert.deepEqual(rows[11], { number: 12, white: 'O-O-O', black: 'Ta8-d8' });
        assert.deepEqual(rows[16], { number: 17, white: 'Td1-d8#', black: null });
    });

    test('captures et matériel : Blancs 14 points pris, Noirs 24 → avantage matériel des Noirs (−10) malgré le mat', () => {
        const captures = getCaptures(playAll(newGame(), OPERA).chess);
        assert.deepEqual(captures, { w: ['p', 'p', 'p', 'n', 'b', 'r'], b: ['p', 'n', 'n', 'b', 'r', 'q'] });
        assert.equal(getMaterialBalance(captures), -10);
    });

    test('statut final : échec et mat, les Blancs gagnent', () => {
        assert.equal(getStatusInfo(playAll(newGame(), OPERA)).text, 'Échec et mat — les Blancs gagnent');
    });
});
