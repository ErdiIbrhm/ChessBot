/**
 * Pièces capturées et avantage matériel simple.
 * Module sans DOM (testé avec Node). Tout est déduit des coups réellement joués
 * (`move.captured` dans l'historique de Chess.js), y compris la prise en passant
 * (Chess.js indique captured = 'p') et la capture d'une pièce issue d'une promotion
 * (Chess.js indique le type réel de la pièce prise, par exemple 'q').
 *
 * Il ne s'agit PAS d'une évaluation de la position : seulement la somme des valeurs
 * conventionnelles des pièces prises de chaque côté.
 */

/** Valeurs conventionnelles ; le roi n'est jamais capturé et ne compte pas. */
export const PIECE_VALUES = Object.freeze({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 });

/** Ordre d'affichage : de la moins précieuse à la plus précieuse (comme la maquette : pion, cavalier…). */
const DISPLAY_ORDER = ['p', 'n', 'b', 'r', 'q'];

/**
 * Pièces prises par chaque camp.
 * @param {import('../../vendor/chess.js/chess.js').Chess} chess
 * @returns {{w: string[], b: string[]}} types des pièces prises PAR les Blancs (w) et PAR les Noirs (b)
 */
export function getCaptures(chess) {
    const captures = { w: [], b: [] };
    for (const move of chess.history({ verbose: true })) {
        if (move.captured) {
            captures[move.color].push(move.captured);
        }
    }
    const byOrder = (a, b) => DISPLAY_ORDER.indexOf(a) - DISPLAY_ORDER.indexOf(b);
    return { w: captures.w.sort(byOrder), b: captures.b.sort(byOrder) };
}

/** Somme des valeurs d'une liste de types de pièces. */
export function materialValue(types) {
    return types.reduce((sum, type) => sum + PIECE_VALUES[type], 0);
}

/**
 * Différence matérielle : positive = avantage des Blancs, négative = avantage des Noirs, 0 = égalité.
 * @param {{w: string[], b: string[]}} captures
 */
export function getMaterialBalance(captures) {
    return materialValue(captures.w) - materialValue(captures.b);
}
