/**
 * Relie l'échiquier affiché à la partie en cours : clics et clavier sur les cases,
 * sélection, coups, promotion, surbrillances et statut.
 *
 *   clic sur une case ─► resolveClick() (game/selection.js) ─► action
 *        select / deselect ─► surbrillances
 *        move              ─► game.playPlayerMove() ─► réaffichage
 *        promote           ─► askPromotion() ─► game.playPlayerMove({ promotion })
 *
 * L'affichage est toujours recalculé à partir de Chess.js (game.getPieces()) après un coup :
 * il ne peut pas diverger de l'état réel.
 */
import { resolveClick } from '../game/selection.js';
import { renderPieces, setSquareState } from './board.js';
import { askPromotion } from './promotion.js';

/** Messages de fin de partie (le résultat complet sera affiché en phase 7). */
const END_MESSAGES = {
    checkmate: 'Échec et mat',
    stalemate: 'Pat — match nul',
    insufficient: 'Matériel insuffisant — match nul',
    repetition: 'Répétition de position — match nul',
    fifty: 'Règle des 50 coups — match nul',
};

/** Touches fléchées → déplacement dans l'ordre d'affichage des 64 cases. */
const ARROW_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 };

/**
 * @param {{board: HTMLElement, status: HTMLElement, promotionDialog: HTMLDialogElement}} elements
 */
export function createBoardController({ board, status, promotionDialog }) {
    /** @type {import('../game/game.js').ChessGame|null} */
    let game = null;
    let selected = null;
    let busy = false; // vrai pendant le choix de promotion

    /** Recalcule toutes les surbrillances à partir de la sélection et de la partie. */
    function refreshHighlights(targets = []) {
        const last = game.getLastMove();
        const checked = game.getCheckedKingSquare();
        setSquareState(board, 'selected', selected ? [selected] : []);
        setSquareState(board, 'move', targets.filter((t) => !t.isCapture).map((t) => t.to));
        setSquareState(board, 'capture', targets.filter((t) => t.isCapture).map((t) => t.to));
        setSquareState(board, 'lastMove', last ? [last.from, last.to] : []);
        setSquareState(board, 'check', checked ? [checked] : []);
    }

    /** Statut minimal (texte + état) ; la barre de statut complète est prévue en phase 5. */
    function refreshStatus() {
        const result = game.getStatus();
        let state;
        let text;
        if (result.isOver) {
            state = 'over';
            text = `Partie terminée : ${END_MESSAGES[result.reason]}`;
        } else if (game.isPlayerTurn()) {
            state = 'player';
            text = game.getCheckedKingSquare() ? 'Échec ! À votre tour' : 'À votre tour';
        } else {
            state = 'robot';
            text = 'Tour du robot';
        }
        status.dataset.state = state;
        status.querySelector('.status-bar__text').textContent = text;
        board.dataset.turn = state;
    }

    /** Réaffiche tout après un coup (position, surbrillances, statut). */
    function refreshAll() {
        selected = null;
        renderPieces(board, game.getPieces());
        refreshHighlights();
        refreshStatus();
    }

    async function handleSquare(square) {
        if (!game || busy) {
            return;
        }
        const action = resolveClick(game, selected, square);
        switch (action.type) {
        case 'select':
            selected = action.square;
            refreshHighlights(action.targets);
            break;
        case 'deselect':
            selected = null;
            refreshHighlights();
            break;
        case 'move':
            game.playPlayerMove({ from: action.from, to: action.to });
            refreshAll();
            break;
        case 'promote':
            await promote(action.from, action.to);
            break;
        default:
            break; // 'ignore' : rien à faire
        }
    }

    /** Demande la pièce de promotion ; annuler laisse la pièce sélectionnée, sans coup joué. */
    async function promote(from, to) {
        busy = true;
        const piece = await askPromotion(promotionDialog, game.playerColor);
        busy = false;
        if (piece) {
            game.playPlayerMove({ from, to, promotion: piece });
            refreshAll();
        }
    }

    /* ----- Clavier : flèches pour se déplacer, Entrée / Espace pour « cliquer » ----- */

    function onKeyDown(event) {
        const current = event.target.closest('.square');
        if (!current) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handleSquare(current.dataset.square);
            return;
        }
        const step = ARROW_STEPS[event.key];
        if (!step) return;
        event.preventDefault();
        const squares = [...board.querySelectorAll('.square')];
        const from = squares.indexOf(current);
        const to = from + step;
        const leavesRow = Math.abs(step) === 1 && Math.floor(to / 8) !== Math.floor(from / 8);
        if (to >= 0 && to < 64 && !leavesRow) {
            focusSquare(squares[to]);
        }
    }

    /** Une seule case est atteignable par Tab (« roving tabindex ») ; les flèches déplacent le focus. */
    function focusSquare(element, { moveFocus = true } = {}) {
        board.querySelectorAll('.square[tabindex="0"]').forEach((sq) => sq.setAttribute('tabindex', '-1'));
        element.setAttribute('tabindex', '0');
        if (moveFocus) element.focus();
    }

    board.addEventListener('click', (event) => {
        const square = event.target.closest('.square');
        if (square) handleSquare(square.dataset.square);
    });
    board.addEventListener('keydown', onKeyDown);

    return {
        /**
         * Démarre l'affichage d'une partie (l'échiquier doit déjà être construit et orienté).
         * @param {import('../game/game.js').ChessGame} newGame
         */
        start(newGame) {
            game = newGame;
            busy = false;
            board.querySelectorAll('.square').forEach((sq) => sq.setAttribute('tabindex', '-1'));
            const homeSquare = board.querySelector(`[data-square="e${game.playerColor === 'w' ? 1 : 8}"]`);
            focusSquare(homeSquare, { moveFocus: false });
            refreshAll();
        },

        /**
         * Applique un coup de l'adversaire (utilisé par le robot à partir de la phase 6).
         * @param {{from: string, to: string, promotion?: string}} move
         * @returns {boolean} vrai si le coup était légal et a été joué
         */
        playOpponentMove(move) {
            if (!game || game.turn !== game.robotColor) return false;
            const played = game.play(move);
            if (played) refreshAll();
            return Boolean(played);
        },

        /** Partie affichée (lecture seule pour le reste de l'application). */
        getGame() {
            return game;
        },
    };
}
