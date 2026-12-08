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
 * Niveaux de difficulté (F03, F12, réponse Q8). Les descriptions reprennent la maquette.
 *
 * Réglages du moteur (phase 6), vérifiés sur le moteur embarqué et calibrés par
 * tools/calibrate-levels.mjs (voir docs/rapport-phase-6.md) :
 * - skillLevel : option UCI « Skill Level » (0 à 20, annoncée par Stockfish 19 Lite).
 *   En dessous de 20, Stockfish choisit volontairement, avec une part de hasard,
 *   un coup moins bon parmi plusieurs candidats : plus le niveau est bas, plus l'écart est grand.
 * - movetime : temps de recherche demandé (ms), toujours inférieur à la limite de 5 s.
 */
export const DIFFICULTIES = Object.freeze({
    easy: Object.freeze({ label: 'Facile', description: 'Réflexion légère', skillLevel: 0, movetime: 300 }),
    medium: Object.freeze({ label: 'Moyen', description: 'Réflexion moyenne', skillLevel: 6, movetime: 1000 }),
    hard: Object.freeze({ label: 'Difficile', description: 'Réflexion profonde', skillLevel: 20, movetime: 3000 }),
});

/**
 * Délais de sécurité d'une recherche (F13 : 5 s maximum par coup) :
 * « stop » est envoyé au moteur après ENGINE_STOP_AFTER_MS ; s'il n'a toujours pas répondu à
 * ENGINE_GIVE_UP_AFTER_MS, le robot joue le meilleur coup déjà annoncé (ou un coup de secours).
 */
export const ENGINE_STOP_AFTER_MS = 4300;
export const ENGINE_GIVE_UP_AFTER_MS = 4800;

/** Paramètres présélectionnés à l'ouverture de la configuration (comme dans la maquette). */
export const DEFAULT_SETTINGS = Object.freeze({ playerColor: 'w', difficulty: 'medium' });

/**
 * Délai entre la fin d'une partie (mat, nulle) et l'écran de résultat : le joueur voit d'abord
 * le dernier coup sur l'échiquier (phase 7). L'abandon affiche le résultat immédiatement.
 */
export const END_SCREEN_DELAY_MS = 1500;
