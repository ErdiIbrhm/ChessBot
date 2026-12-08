/**
 * Lecture et remplissage du contenu des écrans (sans logique de navigation).
 *
 * - Formulaire de configuration : lecture des choix / affichage des choix courants.
 * - Écran Partie : pastille « Vous : … · Niveau : … ».
 * - Écran Fin de partie : résultat, raison, score, niveau.
 */
import { describeSettings } from '../state.js';

/** Glyphe et classe affichés selon l'issue de la partie. */
const OUTCOMES = {
    victory: { title: 'VICTOIRE', icon: '♛' },
    defeat: { title: 'DÉFAITE', icon: '♚' },
    draw: { title: 'MATCH NUL', icon: '½' },
};

/**
 * Lit les choix du formulaire de configuration.
 * @param {HTMLFormElement} form
 * @returns {{playerColor: string, difficulty: string}}
 */
export function readConfigForm(form) {
    const data = new FormData(form);
    return { playerColor: data.get('playerColor'), difficulty: data.get('difficulty') };
}

/**
 * Coche dans le formulaire les choix correspondant aux paramètres.
 * @param {HTMLFormElement} form
 * @param {{playerColor: string, difficulty: string}} settings
 */
export function fillConfigForm(form, settings) {
    form.elements.playerColor.value = settings.playerColor;
    form.elements.difficulty.value = settings.difficulty;
}

/**
 * Met à jour l'en-tête de l'écran Partie avec les paramètres choisis.
 * @param {{playerColor: string, difficulty: string}} settings
 */
export function renderGameHeader(settings) {
    document.getElementById('game-info').textContent = describeSettings(settings);
}

/**
 * Remplit l'écran Fin de partie.
 * @param {import('../game/result.js').GameResult} result
 */
export function renderResult(result) {
    const outcome = OUTCOMES[result.outcome];
    const card = document.getElementById('result-card');
    card.dataset.outcome = result.outcome;
    document.getElementById('result-icon').textContent = outcome.icon;
    document.getElementById('result-title').textContent = outcome.title;
    document.getElementById('result-winner').textContent = result.winnerLine;
    document.getElementById('result-reason').textContent = result.reason;
    document.getElementById('result-score').textContent = result.score;
    document.getElementById('result-level').textContent = result.levelLine;
}

/**
 * Boutons de l'en-tête et voile de pause, selon l'état de la partie (phase 7).
 * - Pause ↔ Reprendre (aria-pressed), désactivé quand la partie est terminée ;
 * - Abandonner désactivé quand la partie est terminée ;
 * - voile « Partie en pause » sur l'échiquier.
 * @param {import('../game/game.js').ChessGame} game
 */
export function renderGameControls(game) {
    const paused = game.isPaused();
    const over = game.getStatus().isOver;
    const pauseButton = document.getElementById('btn-pause');
    pauseButton.textContent = paused ? 'Reprendre' : 'Pause';
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.disabled = over;
    document.getElementById('btn-abandon').disabled = over;
    document.getElementById('pause-overlay').hidden = !paused;
}
