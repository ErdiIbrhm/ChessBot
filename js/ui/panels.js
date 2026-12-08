/**
 * Panneaux d'information de l'écran Partie : historique des coups, pièces capturées,
 * avantage matériel et barre de statut.
 *
 * `renderGamePanels(game, robotInfo)` est appelé après chaque changement de la partie
 * ou de l'état du robot (réflexion). Tout est recalculé depuis Chess.js par les modules
 * de js/game/ : ce module ne fait qu'afficher.
 */
import { getHistoryRows } from '../game/history.js';
import { getCaptures, getMaterialBalance } from '../game/material.js';
import { getStatusInfo } from '../game/status.js';
import { describePiece } from '../game/position.js';
import { pieceImagePath } from './board.js';

const elements = {
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    capturedByRobot: document.getElementById('captured-by-robot'),
    capturedByPlayer: document.getElementById('captured-by-player'),
    advantageRobot: document.getElementById('advantage-robot'),
    advantagePlayer: document.getElementById('advantage-player'),
    status: document.getElementById('game-status'),
};

/**
 * Met à jour tous les panneaux.
 * @param {import('../game/game.js').ChessGame} game
 * @param {{thinking: boolean, enabled: boolean, engineError: string|null}} robotInfo état du robot
 */
export function renderGamePanels(game, robotInfo) {
    renderHistory(getHistoryRows(game.chess));

    const captures = getCaptures(game.chess);
    const { playerColor, robotColor } = game;
    renderCaptured(elements.capturedByPlayer, captures[playerColor], robotColor);
    renderCaptured(elements.capturedByRobot, captures[robotColor], playerColor);

    // Bilan positif = avantage des Blancs ; on le ramène au point de vue de chaque panneau.
    const whiteBalance = getMaterialBalance(captures);
    const playerBalance = playerColor === 'w' ? whiteBalance : -whiteBalance;
    renderAdvantage(elements.advantagePlayer, playerBalance);
    renderAdvantage(elements.advantageRobot, -playerBalance);

    renderStatus(getStatusInfo(game, robotInfo));
}

/** Historique : une ligne par tour, la dernière mise en évidence (comme la maquette). */
function renderHistory(rows) {
    const { historyList, historyEmpty } = elements;
    historyList.replaceChildren(...rows.map((row, index) => {
        const item = document.createElement('li');
        item.className = 'history-row';
        if (index === rows.length - 1) item.classList.add('history-row--current');
        item.append(
            createCell('history-row__number', `${row.number}.`),
            createCell('history-row__move', row.white ?? '…'),
            createCell('history-row__move', row.black ?? ''),
        );
        return item;
    }));
    historyEmpty.hidden = rows.length > 0;
    historyList.scrollTop = historyList.scrollHeight; // dernier coup toujours visible
}

function createCell(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
}

/**
 * Pièces capturées, avec les SVG locaux.
 * @param {HTMLElement} tray liste <ul>
 * @param {string[]} types types des pièces prises
 * @param {'w'|'b'} victimColor couleur des pièces prises
 */
function renderCaptured(tray, types, victimColor) {
    tray.replaceChildren(...types.map((type) => {
        const piece = { type, color: victimColor };
        const item = document.createElement('li');
        const img = document.createElement('img');
        img.className = 'captured-piece';
        img.src = pieceImagePath(piece);
        img.alt = describePiece(piece);
        img.dataset.piece = `${victimColor}${type}`;
        item.append(img);
        return item;
    }));
}

/** « Avantage matériel : égalité / +3 / −3 » du point de vue du camp du panneau. */
function renderAdvantage(element, balance) {
    const value = balance === 0 ? 'égalité' : `${balance > 0 ? '+' : '−'}${Math.abs(balance)}`;
    element.textContent = `Avantage matériel : ${value}`;
    element.dataset.sign = balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'zero';
}

/** Barre de statut : voyant, texte principal, précision éventuelle. */
function renderStatus(info) {
    const { status } = elements;
    status.dataset.state = info.state;
    status.dataset.check = String(info.check);
    status.dataset.thinking = String(info.thinking);
    status.querySelector('.status-bar__text').textContent = info.text;
    const detail = status.querySelector('.status-bar__detail');
    detail.textContent = info.detail ? `· ${info.detail}` : '';
    detail.hidden = !info.detail;
}
