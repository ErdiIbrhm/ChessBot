/**
 * Constantes globales de l'application.
 * Regroupées ici pour éviter les « valeurs magiques » dispersées dans le code.
 * Ce module ne dépend pas du DOM : il est aussi utilisé par les tests Node.
 */

export const APP_VERSION = '1.0';

/** Chemin du moteur Stockfish (exécuté comme script de Web Worker). */
export const ENGINE_PATH = 'vendor/stockfish/stockfish-19-lite-single.js';

/** Temps de réflexion maximal du robot par coup (cahier des charges, F13). */
export const MAX_THINK_TIME_MS = 5000;

/** Couleurs jouables, avec les codes de Chess.js ('w' = blancs, 'b' = noirs). */
export const PLAYER_COLORS = Object.freeze({
    w: Object.freeze({ label: 'Blancs' }),
    b: Object.freeze({ label: 'Noirs' }),
});

/**
 * Niveaux de difficulté (F03, réponse Q8). Les descriptions reprennent la maquette.
 * Les réglages du moteur seront ajoutés en phase 6.
 */
export const DIFFICULTIES = Object.freeze({
    easy: Object.freeze({ label: 'Facile', description: 'Réflexion légère' }),
    medium: Object.freeze({ label: 'Moyen', description: 'Réflexion moyenne' }),
    hard: Object.freeze({ label: 'Difficile', description: 'Réflexion profonde' }),
});

/** Paramètres présélectionnés à l'ouverture de la configuration (comme dans la maquette). */
export const DEFAULT_SETTINGS = Object.freeze({ playerColor: 'w', difficulty: 'medium' });
