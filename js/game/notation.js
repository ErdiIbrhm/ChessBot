/**
 * Notation française longue des coups (décision de phase 1, docs/architecture.md §7.1).
 * Module sans DOM (testé avec Node).
 *
 *   Cavalier g1 → f3          Cg1-f3
 *   Fou c4 prend f7, échec    Fc4xf7+
 *   Pion e7 → e8, promu dame  e7-e8=D
 *   Petit / grand roque       O-O / O-O-O
 *   Prise en passant          e5xd6 e.p.
 *
 * La notation est construite à partir d'un coup Chess.js réellement joué (objet Move) :
 * pièce, cases, capture, promotion et type de coup viennent de Chess.js ; le « + » / « # »
 * est repris de la notation SAN calculée par Chess.js.
 */

/** Lettres françaises : R roi, D dame, T tour, F fou, C cavalier ; rien pour le pion. */
export const FRENCH_LETTERS = Object.freeze({ k: 'R', q: 'D', r: 'T', b: 'F', n: 'C', p: '' });

/**
 * @param {import('../../vendor/chess.js/chess.js').Move} move coup joué (history({ verbose: true }))
 * @returns {string} notation française longue
 */
export function formatMove(move) {
    const suffix = move.san.endsWith('#') ? '#' : move.san.endsWith('+') ? '+' : '';

    if (move.isKingsideCastle()) return `O-O${suffix}`;
    if (move.isQueensideCastle()) return `O-O-O${suffix}`;

    const piece = FRENCH_LETTERS[move.piece];
    const separator = move.captured ? 'x' : '-';
    const promotion = move.promotion ? `=${FRENCH_LETTERS[move.promotion]}` : '';
    const enPassant = move.isEnPassant() ? ' e.p.' : '';
    return `${piece}${move.from}${separator}${move.to}${promotion}${suffix}${enPassant}`;
}
