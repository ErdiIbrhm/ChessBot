/**
 * Tests d'initialisation (phase 1) — exécutés avec le lanceur intégré à Node :
 *   npm test
 *
 * Ils vérifient que les fichiers indispensables existent et que la version
 * embarquée de Chess.js fonctionne. Les tests des règles (roque, prise en
 * passant, promotion, nulles…) seront ajoutés en phase 4.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { Chess } from '../vendor/chess.js/chess.js';

const REQUIRED_FILES = [
    'index.html',
    'css/tokens.css',
    'css/main.css',
    'js/main.js',
    'js/config.js',
    'fonts/inter-latin-wght-normal.woff2',
    'vendor/chess.js/chess.js',
    'vendor/stockfish/stockfish-19-lite-single.js',
    'vendor/stockfish/stockfish-19-lite-single.wasm',
    // 12 pièces SVG : couleur (w/b) + type (K Q R B N P)
    ...['w', 'b'].flatMap((color) =>
        ['K', 'Q', 'R', 'B', 'N', 'P'].map((type) => `assets/pieces/cburnett/${color}${type}.svg`)),
];

test('les fichiers indispensables sont présents', async () => {
    for (const file of REQUIRED_FILES) {
        await access(new URL(`../${file}`, import.meta.url));
    }
});

test('Chess.js : 20 coups légaux dans la position initiale', () => {
    assert.equal(new Chess().moves().length, 20);
});

test('Chess.js : un coup illégal est refusé', () => {
    const game = new Chess();
    assert.throws(() => game.move('e5')); // un pion blanc ne peut pas aller en e5
});

test('Chess.js : détection d\'un échec et mat (mat du berger)', () => {
    const game = new Chess();
    ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'].forEach((move) => game.move(move));
    assert.equal(game.isCheckmate(), true);
});
