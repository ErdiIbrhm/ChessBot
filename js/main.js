/**
 * Point d'entrée de ChessBot.
 *
 * Phase 1 : affiche la version et exécute les vérifications de démarrage
 * (Chess.js et Stockfish). La navigation entre écrans et la logique de jeu
 * seront ajoutées dans les phases suivantes.
 */
import { APP_VERSION } from './config.js';
import { checkRules, checkEngine } from './diagnostics.js';

/**
 * Met à jour une ligne du diagnostic affiché sous le menu.
 * @param {'rules'|'engine'} check
 * @param {'ok'|'error'} state
 * @param {string} message
 */
function report(check, state, message) {
    const item = document.querySelector(`#init-status [data-check="${check}"]`);
    item.dataset.state = state;
    item.textContent = message;
    (state === 'ok' ? console.info : console.error)(`[ChessBot] ${message}`);
}

async function init() {
    document.getElementById('app-version').textContent = APP_VERSION;

    try {
        report('rules', 'ok', checkRules());
    } catch (error) {
        report('rules', 'error', `Chess.js : ${error.message}`);
    }

    try {
        report('engine', 'ok', await checkEngine());
    } catch (error) {
        report('engine', 'error', `Stockfish : ${error.message}`);
    }
}

init();
