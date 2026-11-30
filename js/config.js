/**
 * Constantes globales de l'application.
 * Regroupées ici pour éviter les « valeurs magiques » dispersées dans le code.
 */

export const APP_VERSION = '1.0';

/** Chemin du moteur Stockfish (exécuté comme script de Web Worker). */
export const ENGINE_PATH = 'vendor/stockfish/stockfish-19-lite-single.js';

/** Temps de réflexion maximal du robot par coup (cahier des charges, F13). */
export const MAX_THINK_TIME_MS = 5000;
