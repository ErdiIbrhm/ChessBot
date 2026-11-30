/**
 * Vérifications de démarrage — PHASE 1 UNIQUEMENT.
 *
 * Ce module confirme que les deux bibliothèques embarquées fonctionnent
 * dans le navigateur, sans Internet :
 *   1. Chess.js est importable et calcule les coups légaux ;
 *   2. Stockfish démarre dans un Web Worker et répond au protocole UCI.
 *
 * Il sera supprimé lorsque le gestionnaire de partie et le module IA
 * définitifs seront en place.
 */
import { Chess } from '../vendor/chess.js/chess.js';
import { ENGINE_PATH } from './config.js';

/** Délai au-delà duquel on considère que le moteur ne répond pas. */
const ENGINE_TIMEOUT_MS = 10000;

/**
 * Vérifie Chess.js : la position initiale doit offrir exactement 20 coups légaux.
 * @returns {string} message de réussite
 */
export function checkRules() {
    const game = new Chess();
    const moveCount = game.moves().length;
    if (moveCount !== 20) {
        throw new Error(`20 coups attendus dans la position initiale, ${moveCount} obtenus`);
    }
    return 'Chess.js chargé — 20 coups légaux dans la position initiale';
}

/**
 * Vérifie Stockfish : démarre le Worker, envoie « uci » puis « isready »
 * et attend « readyok ». Le Worker est arrêté à la fin du test.
 * @returns {Promise<string>} message de réussite (nom du moteur)
 */
export function checkEngine() {
    return new Promise((resolve, reject) => {
        const worker = new Worker(ENGINE_PATH);
        let engineName = 'Stockfish';

        const timer = setTimeout(() => {
            worker.terminate();
            reject(new Error(`aucune réponse après ${ENGINE_TIMEOUT_MS / 1000} s`));
        }, ENGINE_TIMEOUT_MS);

        worker.onmessage = (event) => {
            const line = String(event.data);
            if (line.startsWith('id name ')) {
                engineName = line.slice('id name '.length);
            } else if (line === 'uciok') {
                worker.postMessage('isready');
            } else if (line === 'readyok') {
                clearTimeout(timer);
                worker.terminate();
                resolve(`${engineName} prêt dans un Web Worker`);
            }
        };

        worker.onerror = (event) => {
            clearTimeout(timer);
            worker.terminate();
            reject(new Error(event.message || 'impossible de démarrer le Worker'));
        };

        worker.postMessage('uci');
    });
}
