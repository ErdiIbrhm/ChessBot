/**
 * Construction du résultat affiché sur l'écran Fin de partie (F27, réponses Q27, Q31, Q32).
 * Module sans DOM (testé avec Node).
 *
 * Le résultat est déduit de ChessGame.getStatus(), c'est-à-dire de Chess.js (mat, pat,
 * matériel insuffisant, répétition, 50 coups) ou de l'abandon du joueur, puis présenté
 * du point de vue du joueur humain : victoire, défaite ou match nul.
 */
import { DIFFICULTIES, PLAYER_COLORS } from '../config.js';

/** Résultat officiel du point de vue des Blancs, selon le vainqueur. */
const SCORE_BY_WINNER = Object.freeze({ w: '1 – 0', b: '0 – 1', draw: '½ – ½' });

/** Raison affichée pour chaque fin de partie (libellés de la réponse Q32). */
export const END_REASONS = Object.freeze({
    checkmate: 'Échec et mat',
    stalemate: 'Pat',
    insufficient: 'Matériel insuffisant',
    repetition: 'Répétition de position',
    fifty: 'Règle des 50 coups',
    resignation: 'Abandon du joueur',
});

/** Phrase indiquant le gagnant. */
const WINNER_LINES = Object.freeze({
    victory: 'Vous avez battu le robot',
    defeat: 'Le robot a gagné',
    draw: 'Aucun gagnant',
});

/**
 * @typedef {object} GameResult
 * @property {'victory'|'defeat'|'draw'} outcome  issue du point de vue du joueur humain
 * @property {'checkmate'|'stalemate'|'insufficient'|'repetition'|'fifty'|'resignation'} reasonCode
 * @property {string} reason                      raison de la fin, en français
 * @property {string} winnerLine                  gagnant, en français
 * @property {string} score                       résultat officiel (« 1 – 0 »…)
 * @property {string} levelLine                   rappel du niveau et de la couleur
 */

/**
 * Résultat d'une partie terminée.
 * @param {import('./game.js').ChessGame} game partie terminée (getStatus().isOver = true)
 * @param {{playerColor: 'w'|'b', difficulty: string}} settings
 * @returns {GameResult}
 * @throws {Error} si la partie n'est pas terminée
 */
export function createResult(game, settings) {
    const status = game.getStatus();
    if (!status.isOver) {
        throw new Error('La partie n\'est pas terminée');
    }
    let outcome = 'draw';
    if (status.winner) {
        outcome = status.winner === settings.playerColor ? 'victory' : 'defeat';
    }
    return {
        outcome,
        reasonCode: status.reason,
        reason: END_REASONS[status.reason],
        winnerLine: WINNER_LINES[outcome],
        score: SCORE_BY_WINNER[status.winner ?? 'draw'],
        levelLine: describeLevel(settings),
    };
}

/**
 * Ligne « Niveau » de l'écran de fin, ex. « Moyen · vous jouiez les Blancs ».
 * @param {{playerColor: string, difficulty: string}} settings
 */
export function describeLevel(settings) {
    const color = PLAYER_COLORS[settings.playerColor].label;
    return `${DIFFICULTIES[settings.difficulty].label} · vous jouiez les ${color}`;
}
