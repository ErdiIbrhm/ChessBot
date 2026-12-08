/**
 * Partie d'échecs en cours : enveloppe une instance de Chess.js et la relie au joueur humain.
 * Module sans DOM (testé avec Node).
 *
 * Chess.js reste l'unique source de vérité pour les règles et la position :
 * cette classe ne réimplémente aucune règle, elle répond aux questions de l'interface
 * (« cette pièce est-elle au joueur ? », « où peut-elle aller ? ») et transmet les coups.
 */
import { Chess } from '../../vendor/chess.js/chess.js';
import { getPieces } from './position.js';

/** Pièces proposées lors d'une promotion (codes Chess.js). */
export const PROMOTION_PIECES = Object.freeze(['q', 'r', 'b', 'n']);

/**
 * @typedef {object} Target  destination légale d'une pièce
 * @property {string} to          case d'arrivée
 * @property {boolean} isCapture  le coup prend une pièce (prise en passant comprise)
 * @property {boolean} isPromotion
 */

/**
 * @typedef {object} GameStatus
 * @property {boolean} isOver
 * @property {'checkmate'|'stalemate'|'insufficient'|'repetition'|'fifty'|'resignation'|null} reason
 * @property {'w'|'b'|null} winner  couleur gagnante (mat ou abandon), null pour une nulle
 */

export class ChessGame {
    /**
     * @param {{playerColor: 'w'|'b', fen?: string}} options
     *   `fen` permet de partir d'une position donnée (tests) ; par défaut, position initiale.
     */
    constructor({ playerColor, fen }) {
        this.playerColor = playerColor;
        this.chess = fen ? new Chess(fen) : new Chess();
        /** Partie en pause : aucun coup accepté, ni du joueur ni du robot (phase 7). */
        this.paused = false;
        /** Le joueur a abandonné : la partie est terminée (phase 7). */
        this.resigned = false;
    }

    /** Couleur au trait ('w' ou 'b'). */
    get turn() {
        return this.chess.turn();
    }

    get robotColor() {
        return this.playerColor === 'w' ? 'b' : 'w';
    }

    /** Le joueur humain peut-il jouer maintenant ? (pas en pause, partie non terminée) */
    isPlayerTurn() {
        return this.turn === this.playerColor && !this.paused && !this.getStatus().isOver;
    }

    /* ---------- Pause, reprise, abandon (phase 7) ---------- */

    isPaused() {
        return this.paused;
    }

    /** Met la partie en pause. Refusé si elle est déjà terminée. @returns {boolean} */
    pause() {
        if (this.getStatus().isOver) return false;
        this.paused = true;
        return true;
    }

    /** Reprend la partie exactement dans le même état. */
    resume() {
        this.paused = false;
    }

    /** Abandon du joueur : la partie se termine, le robot gagne. Refusé si elle est déjà terminée. */
    resign() {
        if (this.getStatus().isOver) return false;
        this.resigned = true;
        this.paused = false;
        return true;
    }

    /** Pièces actuellement sur l'échiquier (pour l'affichage). */
    getPieces() {
        return getPieces(this.chess);
    }

    /**
     * Le joueur peut-il sélectionner la pièce de cette case ?
     * Oui seulement si c'est son tour et si la pièce est à lui.
     */
    canSelect(square) {
        const piece = this.chess.get(square);
        return this.isPlayerTurn() && piece?.color === this.playerColor;
    }

    /**
     * Destinations légales de la pièce d'une case, selon Chess.js.
     * Une promotion produit 4 coups Chess.js (dame, tour, fou, cavalier) vers la même case :
     * ils sont regroupés en une seule destination.
     * @returns {Target[]}
     */
    getTargets(square) {
        const targets = new Map();
        for (const move of this.chess.moves({ square, verbose: true })) {
            targets.set(move.to, {
                to: move.to,
                isCapture: move.captured !== undefined,
                isPromotion: move.isPromotion(),
            });
        }
        return [...targets.values()];
    }

    /**
     * Joue un coup s'il est légal. Rien n'est modifié si le coup est refusé.
     * @param {{from: string, to: string, promotion?: string}} move
     * @returns {import('../../vendor/chess.js/chess.js').Move|null} le coup joué, ou null s'il est illégal
     */
    play(move) {
        // Partie en pause ou terminée (mat, nulle, abandon) : aucun coup, quel qu'en soit l'auteur.
        if (this.paused || this.getStatus().isOver) {
            return null;
        }
        try {
            return this.chess.move(move);
        } catch {
            return null; // Chess.js lève une exception pour un coup illégal
        }
    }

    /**
     * Coup du joueur humain : refusé si ce n'est pas son tour ou si la pièce n'est pas à lui.
     * @param {{from: string, to: string, promotion?: string}} move
     */
    playPlayerMove(move) {
        if (!this.canSelect(move.from)) {
            return null;
        }
        return this.play(move);
    }

    /** Dernier coup joué (cases de départ et d'arrivée), ou null en début de partie. */
    getLastMove() {
        const history = this.chess.history({ verbose: true });
        const last = history.at(-1);
        return last ? { from: last.from, to: last.to } : null;
    }

    /** Case du roi au trait s'il est en échec, sinon null. */
    getCheckedKingSquare() {
        if (!this.chess.isCheck()) {
            return null;
        }
        return this.chess.findPiece({ type: 'k', color: this.turn })[0];
    }

    /**
     * Fin de partie : abandon du joueur, ou fin détectée par Chess.js (mat, pat, nulles).
     * @returns {GameStatus}
     */
    getStatus() {
        if (this.resigned) return { isOver: true, reason: 'resignation', winner: this.robotColor };
        const c = this.chess;
        if (c.isCheckmate()) return { isOver: true, reason: 'checkmate', winner: this.turn === 'w' ? 'b' : 'w' };
        if (c.isStalemate()) return { isOver: true, reason: 'stalemate', winner: null };
        if (c.isInsufficientMaterial()) return { isOver: true, reason: 'insufficient', winner: null };
        if (c.isThreefoldRepetition()) return { isOver: true, reason: 'repetition', winner: null };
        if (c.isDrawByFiftyMoves()) return { isOver: true, reason: 'fifty', winner: null };
        return { isOver: false, reason: null, winner: null };
    }
}
