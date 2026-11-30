/**
 * Géométrie de l'échiquier : noms des cases, couleur des cases, ordre d'affichage
 * selon l'orientation. Module sans DOM (testé avec Node).
 *
 * Les noms de cases suivent la notation algébrique utilisée par Chess.js :
 * colonne a → h, rangée 1 → 8 (ex. « e4 »). Ces noms ne changent jamais :
 * retourner l'échiquier modifie uniquement l'ORDRE d'affichage des cases.
 */

export const FILES = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
export const RANKS = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8']);

/**
 * Case claire ou foncée ? a1 est foncée (règle officielle : case claire à droite de chaque joueur).
 * @param {string} square ex. « e4 »
 */
export function isLightSquare(square) {
    const fileIndex = FILES.indexOf(square[0]);
    const rankIndex = RANKS.indexOf(square[1]);
    return (fileIndex + rankIndex) % 2 === 1;
}

/**
 * Les 64 cases dans l'ordre d'affichage : de haut en bas, puis de gauche à droite.
 * - Blancs en bas : a8 … h8 en haut, a1 … h1 en bas.
 * - Noirs en bas  : h1 … a1 en haut, h8 … a8 en bas (rotation de 180°).
 * @param {'w'|'b'} orientation couleur placée en bas de l'écran
 * @returns {string[][]} 8 rangées de 8 noms de cases
 */
export function getDisplayRows(orientation) {
    const ranks = orientation === 'w' ? [...RANKS].reverse() : [...RANKS];
    const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
    return ranks.map((rank) => files.map((file) => `${file}${rank}`));
}

/**
 * Coordonnées affichées en bordure de l'échiquier, dans l'ordre d'affichage.
 * @param {'w'|'b'} orientation
 * @returns {{files: string[], ranks: string[]}} lettres de gauche à droite, chiffres de haut en bas
 */
export function getCoordinateLabels(orientation) {
    const rows = getDisplayRows(orientation);
    return {
        files: rows[7].map((square) => square[0]),
        ranks: rows.map((row) => row[0][1]),
    };
}
