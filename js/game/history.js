/**
 * Historique des coups organisé par tour (numéro, coup des Blancs, coup des Noirs).
 * Module sans DOM (testé avec Node). Calculé à chaque fois depuis l'historique de Chess.js :
 * aucune liste parallèle n'est tenue à jour à la main.
 */
import { formatMove } from './notation.js';

/**
 * @typedef {object} HistoryRow
 * @property {number} number      numéro du tour
 * @property {string|null} white  coup des Blancs (null si la partie a commencé avec les Noirs au trait)
 * @property {string|null} black  coup des Noirs (null tant que les Noirs n'ont pas répondu)
 */

/**
 * @param {import('../../vendor/chess.js/chess.js').Chess} chess
 * @returns {HistoryRow[]}
 */
export function getHistoryRows(chess) {
    const rows = [];
    for (const move of chess.history({ verbose: true })) {
        // Numéro du tour : dernier champ de la position FEN avant le coup.
        const number = Number(move.before.split(' ')[5]);
        let row = rows.at(-1);
        if (!row || row.number !== number) {
            row = { number, white: null, black: null };
            rows.push(row);
        }
        row[move.color === 'w' ? 'white' : 'black'] = formatMove(move);
    }
    return rows;
}
