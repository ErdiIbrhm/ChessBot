/**
 * Lecture d'une position d'échecs sous forme de liste de pièces, à partir de Chess.js.
 * Module sans DOM (testé avec Node).
 *
 * Phase 3 : sert à afficher la position initiale. À partir de la phase 4, le gestionnaire
 * de partie fournira sa propre instance de Chess.js à `getPieces()` après chaque coup.
 */
import { Chess } from '../../vendor/chess.js/chess.js';

/** Noms français des pièces (codes Chess.js : k q r b n p). */
export const PIECE_NAMES = Object.freeze({
    k: 'roi', q: 'dame', r: 'tour', b: 'fou', n: 'cavalier', p: 'pion',
});

/**
 * @typedef {object} Piece
 * @property {string} square  case, ex. « e1 »
 * @property {'k'|'q'|'r'|'b'|'n'|'p'} type
 * @property {'w'|'b'} color
 */

/**
 * Liste des pièces présentes sur l'échiquier.
 * @param {Chess} game instance de Chess.js
 * @returns {Piece[]}
 */
export function getPieces(game) {
    return game.board().flat()
        .filter(Boolean)
        .map(({ square, type, color }) => ({ square, type, color }));
}

/** Pièces de la position initiale officielle (32 pièces). */
export function getInitialPieces() {
    return getPieces(new Chess());
}

/**
 * Description lisible d'une pièce, ex. « cavalier blanc », « dame noire ».
 * @param {Piece} piece
 */
export function describePiece(piece) {
    const feminine = piece.type === 'q' || piece.type === 'r'; // « la dame », « la tour »
    const colors = feminine ? COLOR_NAMES.feminine : COLOR_NAMES.masculine;
    return `${PIECE_NAMES[piece.type]} ${colors[piece.color]}`;
}

/** Accord de la couleur avec le genre du nom de la pièce. */
const COLOR_NAMES = Object.freeze({
    masculine: { w: 'blanc', b: 'noir' },
    feminine: { w: 'blanche', b: 'noire' },
});
