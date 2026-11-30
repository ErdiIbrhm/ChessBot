/**
 * Tests de la géométrie de l'échiquier (js/game/squares.js) et de la position initiale
 * (js/game/position.js). Le rendu dans la page est vérifié par tests/browser/navigation.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { FILES, RANKS, getDisplayRows, getCoordinateLabels, isLightSquare } from '../js/game/squares.js';
import { getInitialPieces, describePiece } from '../js/game/position.js';

/** Position initiale officielle attendue, case par case. */
const EXPECTED_START = {
    a1: 'wr', b1: 'wn', c1: 'wb', d1: 'wq', e1: 'wk', f1: 'wb', g1: 'wn', h1: 'wr',
    a8: 'br', b8: 'bn', c8: 'bb', d8: 'bq', e8: 'bk', f8: 'bb', g8: 'bn', h8: 'br',
    ...Object.fromEntries(FILES.map((f) => [`${f}2`, 'wp'])),
    ...Object.fromEntries(FILES.map((f) => [`${f}7`, 'bp'])),
};

test('64 cases distinctes, de a1 à h8, dans les deux orientations', () => {
    for (const orientation of ['w', 'b']) {
        const squares = getDisplayRows(orientation).flat();
        assert.equal(squares.length, 64);
        assert.equal(new Set(squares).size, 64);
        assert.ok(squares.every((s) => /^[a-h][1-8]$/.test(s)));
    }
});

test('8 rangées de 8 cases', () => {
    const rows = getDisplayRows('w');
    assert.equal(rows.length, 8);
    assert.ok(rows.every((row) => row.length === 8));
});

test('couleurs des cases : a1 foncée, h1 claire, alternance sur tout l\'échiquier', () => {
    assert.equal(isLightSquare('a1'), false);
    assert.equal(isLightSquare('h1'), true);
    assert.equal(isLightSquare('a8'), true);
    assert.equal(isLightSquare('h8'), false);
    assert.equal(isLightSquare('e4'), true);
    assert.equal(isLightSquare('d4'), false);
    const rows = getDisplayRows('w');
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 7; c++) {
            assert.notEqual(isLightSquare(rows[r][c]), isLightSquare(rows[r][c + 1]), `${rows[r][c]}`);
        }
    }
    assert.equal(getDisplayRows('w').flat().filter(isLightSquare).length, 32);
});

test('orientation Blancs : a8 en haut à gauche, h1 en bas à droite', () => {
    const rows = getDisplayRows('w');
    assert.equal(rows[0][0], 'a8');
    assert.equal(rows[0][7], 'h8');
    assert.equal(rows[7][0], 'a1');
    assert.equal(rows[7][7], 'h1');
});

test('orientation Noirs : rotation de 180° (h1 en haut à gauche, a8 en bas à droite)', () => {
    const rows = getDisplayRows('b');
    assert.equal(rows[0][0], 'h1');
    assert.equal(rows[0][7], 'a1');
    assert.equal(rows[7][0], 'h8');
    assert.equal(rows[7][7], 'a8');
    // Rotation exacte : l'ordre Noirs est l'ordre Blancs lu à l'envers.
    assert.deepEqual(rows.flat(), getDisplayRows('w').flat().reverse());
});

test('case claire en bas à droite pour chaque joueur (règle officielle)', () => {
    assert.equal(isLightSquare(getDisplayRows('w')[7][7]), true);
    assert.equal(isLightSquare(getDisplayRows('b')[7][7]), true);
});

test('coordonnées affichées selon l\'orientation', () => {
    assert.deepEqual(getCoordinateLabels('w'), {
        files: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
        ranks: ['8', '7', '6', '5', '4', '3', '2', '1'],
    });
    assert.deepEqual(getCoordinateLabels('b'), {
        files: ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'],
        ranks: ['1', '2', '3', '4', '5', '6', '7', '8'],
    });
    assert.deepEqual(RANKS, ['1', '2', '3', '4', '5', '6', '7', '8']);
});

test('position initiale : 32 pièces, 16 blanches, 16 noires', () => {
    const pieces = getInitialPieces();
    assert.equal(pieces.length, 32);
    assert.equal(pieces.filter((p) => p.color === 'w').length, 16);
    assert.equal(pieces.filter((p) => p.color === 'b').length, 16);
});

test('position initiale : 8 pions, 2 tours, 2 cavaliers, 2 fous, 1 dame, 1 roi par couleur', () => {
    const pieces = getInitialPieces();
    const expected = { p: 8, r: 2, n: 2, b: 2, q: 1, k: 1 };
    for (const color of ['w', 'b']) {
        for (const [type, count] of Object.entries(expected)) {
            assert.equal(pieces.filter((p) => p.color === color && p.type === type).length, count, `${color}${type}`);
        }
    }
});

test('position initiale : chaque pièce sur la bonne case', () => {
    const actual = Object.fromEntries(getInitialPieces().map((p) => [p.square, `${p.color}${p.type}`]));
    assert.deepEqual(actual, EXPECTED_START);
});

test('les 12 fichiers SVG utilisés par la position initiale existent', async () => {
    const files = new Set(getInitialPieces().map((p) => `${p.color}${p.type.toUpperCase()}.svg`));
    assert.equal(files.size, 12);
    for (const file of files) {
        await access(new URL(`../assets/pieces/cburnett/${file}`, import.meta.url));
    }
});

test('description des pièces en français (accord du genre)', () => {
    assert.equal(describePiece({ type: 'n', color: 'w' }), 'cavalier blanc');
    assert.equal(describePiece({ type: 'q', color: 'b' }), 'dame noire');
    assert.equal(describePiece({ type: 'r', color: 'w' }), 'tour blanche');
    assert.equal(describePiece({ type: 'k', color: 'b' }), 'roi noir');
});
