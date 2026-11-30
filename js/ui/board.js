/**
 * Rendu de l'échiquier dans la page : 64 cases, coordonnées, pièces SVG, états visuels.
 *
 * Ce module ne connaît pas les règles : il affiche ce qu'on lui donne.
 * - `renderBoard(container, orientation)` construit les 64 cases dans l'ordre d'affichage ;
 * - `renderPieces(container, pieces)` place les pièces sur leurs cases ;
 * - `setSquareState(container, state, squares)` applique un état visuel (sélection, coups, échec…).
 * Les clics et le clavier sont gérés par js/ui/boardController.js.
 *
 * Chaque case porte son nom réel (`data-square="e4"`) : retourner l'échiquier change
 * l'ordre des cases à l'écran, jamais leur nom ni la position des pièces.
 */
import { getDisplayRows, isLightSquare } from '../game/squares.js';
import { describePiece } from '../game/position.js';

const PIECES_PATH = 'assets/pieces/cburnett';

/** États visuels disponibles et classe CSS correspondante (styles dans css/board.css). */
export const SQUARE_STATES = Object.freeze({
    selected: 'square--selected',     // pièce sélectionnée
    lastMove: 'square--last-move',    // départ et arrivée du dernier coup
    move: 'square--move',             // destination possible (point vert)
    capture: 'square--capture',       // capture possible (anneau rouge)
    check: 'square--check',           // roi en échec (phase 4)
});

/** Chemin du fichier SVG d'une pièce, ex. pion blanc → assets/pieces/cburnett/wP.svg */
export function pieceImagePath(piece) {
    return `${PIECES_PATH}/${piece.color}${piece.type.toUpperCase()}.svg`;
}

/**
 * Construit (ou reconstruit) les 64 cases de l'échiquier.
 * @param {HTMLElement} container élément `.board`
 * @param {'w'|'b'} orientation couleur placée en bas
 */
export function renderBoard(container, orientation) {
    const rows = getDisplayRows(orientation);
    container.replaceChildren(...rows.map((row, rowIndex) => {
        const rowElement = document.createElement('div');
        rowElement.className = 'board__row';
        rowElement.setAttribute('role', 'row');
        rowElement.append(...row.map((square, columnIndex) =>
            createSquare(square, { isBottomRow: rowIndex === 7, isLeftColumn: columnIndex === 0 })));
        return rowElement;
    }));
    container.dataset.orientation = orientation;
}

/**
 * Crée une case avec ses coordonnées éventuelles.
 * Lettre de colonne sur la rangée du bas, chiffre de rangée sur la colonne de gauche,
 * comme sur un échiquier de tournoi vu par le joueur.
 */
function createSquare(square, { isBottomRow, isLeftColumn }) {
    const element = document.createElement('div');
    element.className = `square ${isLightSquare(square) ? 'square--light' : 'square--dark'}`;
    element.dataset.square = square;
    element.setAttribute('role', 'gridcell');
    element.setAttribute('aria-label', square);

    if (isLeftColumn) {
        element.append(createCoordinate('coord coord--rank', square[1]));
    }
    if (isBottomRow) {
        element.append(createCoordinate('coord coord--file', square[0]));
    }
    return element;
}

function createCoordinate(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    span.setAttribute('aria-hidden', 'true'); // le nom complet est déjà dans aria-label
    return span;
}

/**
 * Affiche les pièces : retire les anciennes, place chaque pièce sur sa case.
 * @param {HTMLElement} container
 * @param {import('../game/position.js').Piece[]} pieces
 */
export function renderPieces(container, pieces) {
    container.querySelectorAll('.piece').forEach((img) => img.remove());
    container.querySelectorAll('.square').forEach((element) => {
        element.setAttribute('aria-label', element.dataset.square);
    });

    for (const piece of pieces) {
        const squareElement = container.querySelector(`[data-square="${piece.square}"]`);
        const img = document.createElement('img');
        img.className = 'piece';
        img.src = pieceImagePath(piece);
        img.alt = '';               // décrit par l'aria-label de la case
        img.draggable = false;
        img.dataset.piece = `${piece.color}${piece.type}`;
        squareElement.append(img);
        squareElement.setAttribute('aria-label', `${piece.square}, ${describePiece(piece)}`);
    }
}

/**
 * Applique un état visuel à des cases (et le retire de toutes les autres).
 * Préparé pour la phase 4 : sélection, coups possibles, captures possibles, dernier coup.
 * @param {HTMLElement} container
 * @param {keyof SQUARE_STATES} state
 * @param {string[]} squares cases concernées ([] pour effacer)
 */
export function setSquareState(container, state, squares) {
    const className = SQUARE_STATES[state];
    container.querySelectorAll(`.${className}`).forEach((element) => element.classList.remove(className));
    for (const square of squares) {
        container.querySelector(`[data-square="${square}"]`)?.classList.add(className);
    }
}
