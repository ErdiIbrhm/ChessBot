/**
 * Texte et état de la barre de statut, déduits de la partie réelle et de l'état du robot.
 * Module sans DOM (testé avec Node).
 */

const COLOR_NAMES = { w: 'Blancs', b: 'Noirs' };

/** Raisons de fin de partie fournies par ChessGame.getStatus() (détectées par Chess.js). */
const END_TEXTS = {
    stalemate: 'pat, match nul',
    insufficient: 'nulle par matériel insuffisant',
    repetition: 'nulle par répétition de position',
    fifty: 'nulle par la règle des 50 coups',
};

/** Précisions affichées à côté du texte principal. */
export const STATUS_DETAILS = Object.freeze({
    robotDisabled: 'robot désactivé (mode test)',
    engineFallback: 'moteur indisponible, coup de secours joué',
});

/**
 * @typedef {object} StatusInfo
 * @property {'player'|'robot'|'over'} state  qui doit jouer (ou partie terminée)
 * @property {boolean} thinking                le robot calcule son coup
 * @property {boolean} check                   le roi au trait est en échec (ou mat)
 * @property {string} text                     texte principal
 * @property {string} detail                   précision secondaire (peut être vide)
 */

/**
 * @param {import('./game.js').ChessGame} game
 * @param {{thinking?: boolean, enabled?: boolean, engineError?: string|null}} [robot] état du robot
 * @returns {StatusInfo}
 */
export function getStatusInfo(game, robot = {}) {
    const { thinking = false, enabled = true, engineError = null } = robot;
    const status = game.getStatus();
    const check = game.getCheckedKingSquare() !== null;
    const prefix = check ? 'Échec ! ' : '';

    if (status.isOver) {
        const text = status.reason === 'checkmate'
            ? `Échec et mat — les ${COLOR_NAMES[status.winner]} gagnent`
            : `Partie terminée : ${END_TEXTS[status.reason]}`;
        return { state: 'over', thinking: false, check, text, detail: '' };
    }

    const errorDetail = engineError ? STATUS_DETAILS.engineFallback : '';

    if (game.isPlayerTurn()) {
        return { state: 'player', thinking: false, check, text: `${prefix}À votre tour`, detail: errorDetail };
    }

    if (thinking) {
        return { state: 'robot', thinking: true, check, text: `${prefix}Le robot réfléchit…`, detail: '' };
    }
    return {
        state: 'robot',
        thinking: false,
        check,
        text: `${prefix}Tour du robot`,
        detail: enabled ? errorDetail : STATUS_DETAILS.robotDisabled,
    };
}
