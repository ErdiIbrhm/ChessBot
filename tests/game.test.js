/**
 * Tests de la partie (js/game/game.js) et de la logique de sélection (js/game/selection.js).
 *
 * Chaque règle est vérifiée sur une VRAIE position d'échecs (notation FEN) choisie pour le cas
 * testé, lorsque la position initiale ne le permet pas (roque, prise en passant, promotion…).
 * Les règles elles-mêmes sont appliquées par Chess.js : ces tests vérifient que ChessBot
 * les utilise correctement et que le joueur humain ne peut jouer que ses coups légaux.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ChessGame, PROMOTION_PIECES } from '../js/game/game.js';
import { resolveClick } from '../js/game/selection.js';
import { getDisplayRows } from '../js/game/squares.js';

/** Cases de destination d'une pièce, triées (pour comparer facilement). */
const targetsOf = (game, square) => game.getTargets(square).map((t) => t.to).sort();
const pieceAt = (game, square) => {
    const p = game.chess.get(square);
    return p ? `${p.color}${p.type}` : null;
};
const sorted = (list) => [...list].sort();

describe('Initialisation', () => {
    test('position initiale standard, 32 pièces, Blancs au trait', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.chess.fen(), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
        assert.equal(game.getPieces().length, 32);
        assert.equal(game.turn, 'w');
        assert.equal(game.getLastMove(), null);
    });

    test('joueur Blancs : c\'est à lui de jouer', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.isPlayerTurn(), true);
        assert.equal(game.robotColor, 'b');
    });

    test('joueur Noirs : les Blancs (robot) commencent, le joueur attend', () => {
        const game = new ChessGame({ playerColor: 'b' });
        assert.equal(game.isPlayerTurn(), false);
        assert.equal(game.canSelect('e7'), false);
        assert.equal(game.robotColor, 'w');
    });
});

describe('Sélection (règles d\'appartenance et de tour)', () => {
    test('le joueur peut sélectionner ses propres pièces', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.canSelect('e2'), true);
        assert.equal(game.canSelect('g1'), true);
    });

    test('le joueur ne peut pas sélectionner une pièce adverse ni une case vide', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.canSelect('e7'), false);
        assert.equal(game.canSelect('e4'), false);
    });

    test('après son coup, le joueur ne peut plus rien sélectionner (tour du robot)', () => {
        const game = new ChessGame({ playerColor: 'w' });
        game.playPlayerMove({ from: 'e2', to: 'e4' });
        assert.equal(game.isPlayerTurn(), false);
        assert.equal(game.canSelect('d2'), false);
    });
});

describe('Coups légaux et illégaux', () => {
    test('pion au départ : une ou deux cases en avant', () => {
        assert.deepEqual(targetsOf(new ChessGame({ playerColor: 'w' }), 'e2'), ['e3', 'e4']);
    });

    test('cavalier : déplacement en L, saute par-dessus les pièces', () => {
        assert.deepEqual(targetsOf(new ChessGame({ playerColor: 'w' }), 'g1'), ['f3', 'h3']);
    });

    test('pièce bloquée au départ (fou c1) : aucun coup', () => {
        assert.deepEqual(targetsOf(new ChessGame({ playerColor: 'w' }), 'c1'), []);
    });

    test('tour : horizontale et verticale, bloquée par ses propres pièces', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/P7/R3K3 w - - 0 1' });
        assert.deepEqual(targetsOf(game, 'a1'), ['b1', 'c1', 'd1']);
    });

    test('fou : diagonales, s\'arrête sur une capture', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/3p4/8/1B6/8/4K3 w - - 0 1' });
        assert.deepEqual(targetsOf(game, 'b3'), sorted(['a4', 'c4', 'd5', 'a2', 'c2', 'd1']));
        assert.equal(game.getTargets('b3').find((t) => t.to === 'd5').isCapture, true);
        assert.equal(game.getTargets('b3').find((t) => t.to === 'c4').isCapture, false);
    });

    test('dame : horizontale, verticale et diagonale (27 cases depuis d4 sur échiquier vide)', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1' });
        const targets = targetsOf(game, 'd4');
        assert.equal(targets.length, 27);
        for (const sq of ['d8', 'a4', 'h4', 'a1', 'h8', 'a7', 'g1']) assert.ok(targets.includes(sq), sq);
    });

    test('roi : une case, jamais sur une case attaquée', () => {
        // La tour noire en a2 contrôle toute la 2e rangée.
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/r7/4K3 w - - 0 1' });
        assert.deepEqual(targetsOf(game, 'e1'), ['d1', 'f1']);
    });

    test('pion : capture en diagonale, bloqué par une pièce devant lui', () => {
        const capture = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/3p4/4P3/4K3 w - - 0 1' });
        assert.deepEqual(targetsOf(capture, 'e2'), ['d3', 'e3', 'e4']);
        const blocked = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/4p3/4P3/4K3 w - - 0 1' });
        assert.deepEqual(targetsOf(blocked, 'e2'), []);
    });

    test('un coup illégal est refusé et la position ne change pas', () => {
        const game = new ChessGame({ playerColor: 'w' });
        const before = game.chess.fen();
        assert.equal(game.playPlayerMove({ from: 'e2', to: 'e5' }), null);
        assert.equal(game.playPlayerMove({ from: 'g1', to: 'g3' }), null);
        assert.equal(game.chess.fen(), before);
    });

    test('le joueur ne peut pas déplacer une pièce adverse', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(game.playPlayerMove({ from: 'e7', to: 'e5' }), null);
        assert.equal(pieceAt(game, 'e7'), 'bp');
    });

    test('le joueur ne peut pas jouer quand ce n\'est pas son tour', () => {
        const game = new ChessGame({ playerColor: 'w' });
        game.playPlayerMove({ from: 'e2', to: 'e4' });
        assert.equal(game.playPlayerMove({ from: 'd2', to: 'd4' }), null);
        assert.equal(game.turn, 'b');
    });
});

describe('Déroulement et cohérence', () => {
    test('après un coup valide : changement de joueur, position et dernier coup à jour', () => {
        const game = new ChessGame({ playerColor: 'w' });
        game.playPlayerMove({ from: 'g1', to: 'f3' });
        assert.equal(game.turn, 'b');
        assert.equal(pieceAt(game, 'f3'), 'wn');
        assert.equal(pieceAt(game, 'g1'), null);
        assert.deepEqual(game.getLastMove(), { from: 'g1', to: 'f3' });
        assert.equal(game.getPieces().length, 32);
        // Les pièces affichées sont exactement celles de Chess.js.
        const displayed = Object.fromEntries(game.getPieces().map((p) => [p.square, `${p.color}${p.type}`]));
        assert.equal(displayed.f3, 'wn');
        assert.equal(displayed.g1, undefined);
    });

    test('coup de l\'adversaire (futur robot) puis à nouveau au joueur', () => {
        const game = new ChessGame({ playerColor: 'w' });
        game.playPlayerMove({ from: 'e2', to: 'e4' });
        assert.ok(game.play({ from: 'e7', to: 'e5' }));
        assert.equal(game.isPlayerTurn(), true);
    });

    test('capture : la pièce prise disparaît (31 pièces)', () => {
        const game = new ChessGame({ playerColor: 'w' });
        game.playPlayerMove({ from: 'e2', to: 'e4' });
        game.play({ from: 'd7', to: 'd5' });
        assert.equal(game.getTargets('e4').find((t) => t.to === 'd5').isCapture, true);
        const move = game.playPlayerMove({ from: 'e4', to: 'd5' });
        assert.equal(move.captured, 'p');
        assert.equal(game.getPieces().length, 31);
        assert.equal(pieceAt(game, 'd5'), 'wp');
        assert.equal(game.getPieces().filter((p) => p.color === 'b' && p.type === 'p').length, 7);
    });
});

describe('Roque', () => {
    const CASTLING_FEN = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';

    test('roque côté roi : roi en g1, tour en f1', () => {
        const game = new ChessGame({ playerColor: 'w', fen: CASTLING_FEN });
        assert.ok(targetsOf(game, 'e1').includes('g1'));
        const move = game.playPlayerMove({ from: 'e1', to: 'g1' });
        assert.ok(move.isKingsideCastle());
        assert.equal(pieceAt(game, 'g1'), 'wk');
        assert.equal(pieceAt(game, 'f1'), 'wr');
        assert.equal(pieceAt(game, 'h1'), null);
    });

    test('roque côté dame : roi en c1, tour en d1', () => {
        const game = new ChessGame({ playerColor: 'w', fen: CASTLING_FEN });
        assert.ok(targetsOf(game, 'e1').includes('c1'));
        const move = game.playPlayerMove({ from: 'e1', to: 'c1' });
        assert.ok(move.isQueensideCastle());
        assert.equal(pieceAt(game, 'c1'), 'wk');
        assert.equal(pieceAt(game, 'd1'), 'wr');
        assert.equal(pieceAt(game, 'a1'), null);
    });

    test('roque côté noir (joueur avec les Noirs)', () => {
        const game = new ChessGame({ playerColor: 'b', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1' });
        game.playPlayerMove({ from: 'e8', to: 'g8' });
        assert.equal(pieceAt(game, 'g8'), 'bk');
        assert.equal(pieceAt(game, 'f8'), 'br');
    });

    test('interdit si le roi traverse une case attaquée', () => {
        // La tour noire en f3 attaque f1 : le petit roque est impossible.
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/5r2/8/4K2R w K - 0 1' });
        assert.ok(!targetsOf(game, 'e1').includes('g1'));
        assert.equal(game.playPlayerMove({ from: 'e1', to: 'g1' }), null);
    });

    test('interdit si la tour a déjà bougé', () => {
        const game = new ChessGame({ playerColor: 'w', fen: CASTLING_FEN });
        game.playPlayerMove({ from: 'h1', to: 'g1' });
        game.play({ from: 'a8', to: 'b8' });
        game.playPlayerMove({ from: 'g1', to: 'h1' });
        game.play({ from: 'b8', to: 'a8' });
        assert.ok(!targetsOf(game, 'e1').includes('g1'), 'petit roque perdu');
        assert.ok(targetsOf(game, 'e1').includes('c1'), 'grand roque toujours possible');
    });
});

describe('Prise en passant', () => {
    test('possible juste après l\'avance de deux cases, le pion pris disparaît', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1' });
        game.play({ from: 'd7', to: 'd5' }); // l'adversaire avance de deux cases
        const target = game.getTargets('e5').find((t) => t.to === 'd6');
        assert.ok(target, 'd6 proposé');
        assert.equal(target.isCapture, true, 'affiché comme une capture');
        const move = game.playPlayerMove({ from: 'e5', to: 'd6' });
        assert.ok(move.isEnPassant());
        assert.equal(pieceAt(game, 'd6'), 'wp');
        assert.equal(pieceAt(game, 'd5'), null, 'pion noir retiré');
        assert.equal(game.getPieces().length, 3);
    });

    test('n\'est plus possible un coup plus tard', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1' });
        game.play({ from: 'd7', to: 'd5' });
        game.playPlayerMove({ from: 'e1', to: 'e2' });
        game.play({ from: 'e8', to: 'e7' });
        assert.ok(!targetsOf(game, 'e5').includes('d6'));
    });
});

describe('Promotion', () => {
    const PROMO_FEN = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';

    test('les 4 coups de promotion de Chess.js forment une seule destination', () => {
        const game = new ChessGame({ playerColor: 'w', fen: PROMO_FEN });
        assert.deepEqual(game.getTargets('e7'), [{ to: 'e8', isCapture: false, isPromotion: true }]);
        assert.equal(game.chess.moves({ square: 'e7' }).length, 4);
    });

    test('chaque choix (dame, tour, fou, cavalier) donne la bonne pièce', () => {
        const expected = { q: 'wq', r: 'wr', b: 'wb', n: 'wn' };
        assert.deepEqual(PROMOTION_PIECES, ['q', 'r', 'b', 'n']);
        for (const piece of PROMOTION_PIECES) {
            const game = new ChessGame({ playerColor: 'w', fen: PROMO_FEN });
            const move = game.playPlayerMove({ from: 'e7', to: 'e8', promotion: piece });
            assert.ok(move.isPromotion());
            assert.equal(pieceAt(game, 'e8'), expected[piece]);
            assert.equal(pieceAt(game, 'e7'), null);
        }
    });

    test('sans choix de pièce, le coup est refusé (pas de dame imposée)', () => {
        const game = new ChessGame({ playerColor: 'w', fen: PROMO_FEN });
        assert.equal(game.playPlayerMove({ from: 'e7', to: 'e8' }), null);
        assert.equal(pieceAt(game, 'e7'), 'wp');
    });

    test('promotion avec capture', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1' });
        const d8 = game.getTargets('e7').find((t) => t.to === 'd8');
        assert.deepEqual(d8, { to: 'd8', isCapture: true, isPromotion: true });
        game.playPlayerMove({ from: 'e7', to: 'd8', promotion: 'n' });
        assert.equal(pieceAt(game, 'd8'), 'wn');
    });

    test('promotion d\'un pion noir (joueur avec les Noirs)', () => {
        const game = new ChessGame({ playerColor: 'b', fen: '4k3/8/8/8/8/8/4p3/K7 b - - 0 1' });
        game.playPlayerMove({ from: 'e2', to: 'e1', promotion: 'r' });
        assert.equal(pieceAt(game, 'e1'), 'br');
    });
});

describe('Échec', () => {
    test('roi en échec détecté, case du roi connue', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1' });
        assert.equal(game.getCheckedKingSquare(), null);
        game.playPlayerMove({ from: 'a1', to: 'a8' });
        assert.equal(game.chess.isCheck(), true);
        assert.equal(game.getCheckedKingSquare(), 'e8');
        assert.deepEqual(targetsOf(game, 'e8'), ['d7', 'e7', 'f7'], 'le roi ne peut fuir que hors de la 8e rangée');
    });

    test('en échec, seuls les coups qui parent l\'échec sont autorisés', () => {
        // La tour a1 donne échec : seules parades = Re2 (fuite) ou Fd1 (interposition).
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/5B2/3P1P2/r3K3 w - - 0 1' });
        assert.equal(game.getCheckedKingSquare(), 'e1');
        assert.deepEqual(sorted(game.chess.moves()), ['Bd1', 'Ke2']);
        assert.deepEqual(targetsOf(game, 'f3'), ['d1']);
        assert.deepEqual(targetsOf(game, 'd2'), [], 'avancer le pion ne pare pas l\'échec');
        assert.equal(game.playPlayerMove({ from: 'd2', to: 'd3' }), null);
    });

    test('une pièce clouée ne peut pas bouger (elle exposerait son roi)', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1' });
        assert.deepEqual(targetsOf(game, 'e2'), []);
        assert.equal(game.playPlayerMove({ from: 'e2', to: 'd3' }), null);
    });

    test('le roi ne peut pas prendre une pièce protégée', () => {
        // Le pion noir e2 est protégé par le fou d3 : Rxe2 laisserait le roi en échec.
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/3b4/4p3/4K3 w - - 0 1' });
        assert.ok(!targetsOf(game, 'e1').includes('e2'));
    });
});

describe('Fins de partie détectées par Chess.js (affichage complet en phase 7)', () => {
    test('échec et mat : partie terminée, vainqueur connu, plus aucun coup possible', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1' });
        assert.deepEqual(game.getStatus(), { isOver: true, reason: 'checkmate', winner: 'b' });
        assert.equal(game.isPlayerTurn(), false);
        assert.equal(game.canSelect('d2'), false);
    });

    test('pat', () => {
        const game = new ChessGame({ playerColor: 'b', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' });
        assert.equal(game.getStatus().reason, 'stalemate');
    });

    test('matériel insuffisant (roi contre roi)', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '8/8/8/8/8/8/k7/K7 w - - 0 1' });
        assert.equal(game.getStatus().reason, 'insufficient');
    });

    test('règle des 50 coups', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 100 80' });
        assert.equal(game.getStatus().reason, 'fifty');
    });

    test('répétition de position (3 fois)', () => {
        const game = new ChessGame({ playerColor: 'w' });
        for (let i = 0; i < 2; i++) {
            game.playPlayerMove({ from: 'g1', to: 'f3' });
            game.play({ from: 'g8', to: 'f6' });
            game.playPlayerMove({ from: 'f3', to: 'g1' });
            game.play({ from: 'f6', to: 'g8' });
        }
        assert.equal(game.getStatus().reason, 'repetition');
    });

    test('partie normale : pas terminée', () => {
        assert.deepEqual(new ChessGame({ playerColor: 'w' }).getStatus(), { isOver: false, reason: null, winner: null });
    });
});

describe('Logique de clic (resolveClick)', () => {
    test('clic sur sa pièce → sélection avec ses destinations', () => {
        const game = new ChessGame({ playerColor: 'w' });
        const action = resolveClick(game, null, 'e2');
        assert.equal(action.type, 'select');
        assert.equal(action.square, 'e2');
        assert.deepEqual(action.targets.map((t) => t.to).sort(), ['e3', 'e4']);
    });

    test('clic sur une pièce adverse ou une case vide sans sélection → ignoré', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(resolveClick(game, null, 'e7').type, 'ignore');
        assert.equal(resolveClick(game, null, 'e4').type, 'ignore');
    });

    test('clic sur la même case → désélection', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.equal(resolveClick(game, 'e2', 'e2').type, 'deselect');
    });

    test('clic sur une autre de ses pièces → changement de sélection', () => {
        const game = new ChessGame({ playerColor: 'w' });
        const action = resolveClick(game, 'e2', 'g1');
        assert.equal(action.type, 'select');
        assert.equal(action.square, 'g1');
    });

    test('clic sur une destination légale → coup', () => {
        const game = new ChessGame({ playerColor: 'w' });
        assert.deepEqual(resolveClick(game, 'e2', 'e4'), { type: 'move', from: 'e2', to: 'e4' });
    });

    test('clic sur une case non autorisée → désélection, aucun coup', () => {
        const game = new ChessGame({ playerColor: 'w' });
        const before = game.chess.fen();
        assert.equal(resolveClick(game, 'e2', 'e5').type, 'deselect');
        assert.equal(resolveClick(game, 'e2', 'd7').type, 'deselect');
        assert.equal(game.chess.fen(), before, 'resolveClick ne modifie jamais la partie');
    });

    test('destination de promotion → demande du choix de pièce', () => {
        const game = new ChessGame({ playerColor: 'w', fen: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1' });
        assert.deepEqual(resolveClick(game, 'e7', 'e8'), { type: 'promote', from: 'e7', to: 'e8' });
    });

    test('tour du robot → tous les clics sont ignorés', () => {
        const game = new ChessGame({ playerColor: 'b' });
        assert.equal(resolveClick(game, null, 'e7').type, 'ignore');
        assert.equal(resolveClick(game, null, 'e2').type, 'ignore');
    });
});

describe('Coordonnées et orientation', () => {
    test('orientation normale et inversée : la case affichée à un endroit donné est la bonne case Chess.js', () => {
        const game = new ChessGame({ playerColor: 'w' });
        // Coin inférieur gauche : a1 (vue Blancs) ou h8 (vue Noirs).
        assert.equal(getDisplayRows('w')[7][0], 'a1');
        assert.equal(pieceAt(game, getDisplayRows('w')[7][0]), 'wr');
        assert.equal(getDisplayRows('b')[7][0], 'h8');
        assert.equal(pieceAt(game, getDisplayRows('b')[7][0]), 'br');
        // Le roi blanc est 5e colonne en partant de la gauche pour les Blancs, 4e pour les Noirs.
        assert.equal(getDisplayRows('w')[7].indexOf('e1'), 4);
        assert.equal(getDisplayRows('b')[0].indexOf('e1'), 3);
    });

    test('joueur Noirs : la sélection et les coups utilisent les vraies cases', () => {
        const game = new ChessGame({ playerColor: 'b' });
        game.play({ from: 'e2', to: 'e4' }); // coup des Blancs (robot)
        // Pour les Noirs, e7 est affichée en haut à gauche + 3 colonnes… mais reste « e7 ».
        const action = resolveClick(game, null, 'e7');
        assert.deepEqual(action.targets.map((t) => t.to).sort(), ['e5', 'e6']);
        assert.ok(game.playPlayerMove({ from: 'e7', to: 'e5' }));
        assert.equal(pieceAt(game, 'e5'), 'bp');
    });
});
