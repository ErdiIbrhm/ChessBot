/**
 * Navigation entre les écrans de l'application à page unique.
 *
 * Chaque écran est une <section class="screen" data-screen="nom"> de index.html.
 * Un seul écran est visible à la fois : les autres portent l'attribut `hidden`.
 * Aucun rechargement de page : on change seulement ce qui est affiché.
 */

/** Titres d'onglet par écran (aide à savoir où l'on est). */
const TITLES = {
    menu: 'ChessBot',
    config: 'Nouvelle partie — ChessBot',
    game: 'Partie en cours — ChessBot',
    end: 'Partie terminée — ChessBot',
    quit: 'Au revoir — ChessBot',
};

let currentScreen = null;

/** @returns {string|null} nom de l'écran affiché */
export function getCurrentScreen() {
    return currentScreen;
}

/**
 * Affiche l'écran demandé et masque les autres.
 * Le focus est placé sur le titre de l'écran pour les lecteurs d'écran et le clavier.
 * @param {keyof TITLES} name
 */
export function showScreen(name) {
    const target = document.querySelector(`.screen[data-screen="${name}"]`);
    if (!target) {
        throw new Error(`Écran inconnu : ${name}`);
    }

    document.querySelectorAll('.screen').forEach((screen) => {
        screen.hidden = screen !== target;
    });

    currentScreen = name;
    document.title = TITLES[name] ?? 'ChessBot';
    target.querySelector('[data-screen-focus]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
}
