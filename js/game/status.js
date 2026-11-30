/**
 * Texte et état de la barre de statut, déduits de la partie réelle.
 * Module sans DOM (testé avec Node).
 *
 * Phase 5 : le robot (Stockfish) n'est pas encore intégré. Quand c'est son tour, le statut
 * l'indique honnêtement (« Tour du robot » + précision), sans prétendre qu'il réfléchit.
 */

const COLOR_NAMES = { w: 'Blancs', b: 'Noirs' };

/** Raisons de fin de partie fournies par ChessGame.getStatus() (détectées par Chess.js). */
const END_TEXTS = {
    stalemate: 'pat, match nul',
    insufficient: 'nulle par matériel insuffisant',
    repetition: 'nulle par répétition de position',
    fifty: 'nulle par la règle des 50 coups',
};

/** Précision affichée au tour du robot tant que l'IA n'est pas branchée (phase 6). */
export const ROBOT_NOT_AVAILABLE = 'le robot n’est pas encore disponible dans cette version';

/**
 * @typedef {object} StatusInfo
 * @property {'player'|'robot'|'over'} state  qui doit jouer (ou partie terminée)
 * @property {boolean} check                   le roi au trait est en échec (ou mat)
 * @property {string} text                     texte principal
 * @property {string} detail                   précision secondaire (peut être vide)
 */

/**
 * @param {import('./game.js').ChessGame} game
 * @returns {StatusInfo}
 */
export function getStatusInfo(game) {
    const status = game.getStatus();
    const check = game.getCheckedKingSquare() !== null;

    if (status.isOver) {
        const text = status.reason === 'checkmate'
            ? `Échec et mat — les ${COLOR_NAMES[status.winner]} gagnent`
            : `Partie terminée : ${END_TEXTS[status.reason]}`;
        return { state: 'over', check, text, detail: '' };
    }

    if (game.isPlayerTurn()) {
        return { state: 'player', check, text: check ? 'Échec ! À votre tour' : 'À votre tour', detail: '' };
    }

    return { state: 'robot', check, text: check ? 'Échec ! Tour du robot' : 'Tour du robot', detail: ROBOT_NOT_AVAILABLE };
}
