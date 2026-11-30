/**
 * Boîte de dialogue de promotion : le joueur choisit dame, tour, fou ou cavalier.
 *
 * Utilise l'élément natif <dialog> (comme la confirmation d'abandon) : fond voilé,
 * focus piégé, Échap = annuler. Tant que la boîte est ouverte, l'échiquier est inaccessible,
 * donc la partie ne peut pas continuer sans choix.
 */
import { PROMOTION_PIECES } from '../game/game.js';
import { pieceImagePath } from './board.js';

/**
 * Ouvre la boîte de dialogue et attend le choix.
 * @param {HTMLDialogElement} dialog élément #dialog-promotion
 * @param {'w'|'b'} color couleur du pion promu (pour afficher les bonnes pièces)
 * @returns {Promise<'q'|'r'|'b'|'n'|null>} pièce choisie, ou null si le joueur annule
 */
export function askPromotion(dialog, color) {
    for (const button of dialog.querySelectorAll('[data-promotion]')) {
        const piece = { color, type: button.dataset.promotion };
        button.querySelector('img').src = pieceImagePath(piece);
    }

    return new Promise((resolve) => {
        const onClose = () => {
            dialog.removeEventListener('close', onClose);
            const choice = dialog.returnValue;
            resolve(PROMOTION_PIECES.includes(choice) ? choice : null);
        };
        dialog.addEventListener('close', onClose);
        dialog.returnValue = '';
        dialog.showModal();
    });
}
