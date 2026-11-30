/**
 * État de l'application : paramètres de la partie choisis sur l'écran Configuration.
 *
 * Conservé uniquement en mémoire (pas de sauvegarde, CDC §7). Le module ne touche
 * pas au DOM, ce qui permet de le tester avec Node. L'état de la partie elle-même
 * (position, tour, pause…) sera géré par le gestionnaire de partie à partir de la phase 4.
 */
import { DEFAULT_SETTINGS, DIFFICULTIES, PLAYER_COLORS } from './config.js';

let settings = { ...DEFAULT_SETTINGS };

/** @returns {{playerColor: 'w'|'b', difficulty: 'easy'|'medium'|'hard'}} copie des paramètres */
export function getSettings() {
    return { ...settings };
}

/**
 * Enregistre les paramètres choisis après validation.
 * @param {{playerColor: string, difficulty: string}} newSettings
 * @returns copie des paramètres enregistrés
 * @throws {Error} si une valeur est inconnue (l'état précédent est conservé)
 */
export function setSettings({ playerColor, difficulty }) {
    if (!Object.hasOwn(PLAYER_COLORS, playerColor)) {
        throw new Error(`Couleur inconnue : ${playerColor}`);
    }
    if (!Object.hasOwn(DIFFICULTIES, difficulty)) {
        throw new Error(`Difficulté inconnue : ${difficulty}`);
    }
    settings = { playerColor, difficulty };
    return getSettings();
}

/** Remet les paramètres par défaut (utile pour les tests). */
export function resetSettings() {
    settings = { ...DEFAULT_SETTINGS };
}

/**
 * Texte de la pastille d'en-tête de l'écran Partie, ex. « Vous : Blancs · Niveau : Moyen ».
 * @param {{playerColor: string, difficulty: string}} s
 */
export function describeSettings(s) {
    return `Vous : ${PLAYER_COLORS[s.playerColor].label} · Niveau : ${DIFFICULTIES[s.difficulty].label}`;
}
