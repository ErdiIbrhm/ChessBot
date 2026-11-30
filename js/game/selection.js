/**
 * Logique de sélection : que faire quand le joueur clique sur une case ?
 * Module sans DOM (testé avec Node). Il ne modifie ni la partie ni la page :
 * il renvoie une ACTION que l'interface exécute (js/ui/boardController.js).
 *
 *   Aucune sélection ── clic sur sa pièce ──► « select »
 *   Pièce sélectionnée ─ clic sur la même case ──► « deselect »
 *                      ─ clic sur une autre de ses pièces ──► « select » (changement)
 *                      ─ clic sur une destination légale ──► « move » ou « promote »
 *                      ─ clic ailleurs ──► « deselect » (aucun coup joué)
 */

/**
 * @typedef {object} SelectionAction
 * @property {'select'|'deselect'|'move'|'promote'|'ignore'} type
 * @property {string} [square]  case sélectionnée (select)
 * @property {import('./game.js').Target[]} [targets]  destinations légales (select)
 * @property {string} [from]  case de départ (move, promote)
 * @property {string} [to]    case d'arrivée (move, promote)
 */

/**
 * @param {import('./game.js').ChessGame} game
 * @param {string|null} selected case actuellement sélectionnée
 * @param {string} clicked case cliquée
 * @returns {SelectionAction}
 */
export function resolveClick(game, selected, clicked) {
    if (!game.isPlayerTurn()) {
        return { type: 'ignore' };
    }

    if (selected === clicked) {
        return { type: 'deselect' };
    }

    if (selected) {
        const target = game.getTargets(selected).find((t) => t.to === clicked);
        if (target) {
            return { type: target.isPromotion ? 'promote' : 'move', from: selected, to: clicked };
        }
    }

    if (game.canSelect(clicked)) {
        return { type: 'select', square: clicked, targets: game.getTargets(clicked) };
    }

    return selected ? { type: 'deselect' } : { type: 'ignore' };
}
