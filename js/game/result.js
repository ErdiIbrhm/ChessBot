/**
 * Construction du résultat affiché sur l'écran Fin de partie (F27).
 *
 * Phase 2 : seul le résultat d'un abandon existe, car il ne dépend d'aucune règle
 * des échecs. Les autres fins (mat, pat, nulles) seront ajoutées en phase 7 à partir
 * de Chess.js.
 */
import { DIFFICULTIES, PLAYER_COLORS } from '../config.js';

/** Résultat officiel du point de vue des Blancs, selon le vainqueur. */
const SCORE_BY_WINNER = Object.freeze({ w: '1 – 0', b: '0 – 1', draw: '½ – ½' });

/**
 * @typedef {object} GameResult
 * @property {'victory'|'defeat'|'draw'} outcome  issue du point de vue du joueur humain
 * @property {string} reason                      raison de la fin, en français
 * @property {string} score                       résultat officiel (« 1 – 0 »…)
 * @property {string} levelLine                   rappel du niveau et de la couleur
 */

/**
 * Résultat d'un abandon du joueur : défaite, le robot gagne.
 * @param {{playerColor: 'w'|'b', difficulty: string}} settings
 * @returns {GameResult}
 */
export function createAbandonResult(settings) {
    const robotColor = settings.playerColor === 'w' ? 'b' : 'w';
    return {
        outcome: 'defeat',
        reason: 'Abandon du joueur',
        score: SCORE_BY_WINNER[robotColor],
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
