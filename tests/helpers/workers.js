/**
 * Outils de test pour le moteur.
 *
 * - FakeWorker : faux Worker scriptable, pour tester précisément les cas difficiles
 *   (moteur muet, réponse tardive, erreur) sans dépendre du vrai moteur.
 * - startRealEngine() : le VRAI Stockfish embarqué lancé dans Node (tools/node-engine.js).
 */
/** Options annoncées par le faux moteur (copie de celles du vrai Stockfish 19 Lite). */
export const FAKE_OPTIONS = [
    'option name Threads type spin default 1 min 1 max 1',
    'option name Skill Level type spin default 20 min 0 max 20',
    'option name UCI_Elo type spin default 1320 min 1320 max 3190',
    'option name Ponder type check default false',
];

export class FakeWorker {
    /**
     * @param {object} behaviour
     * @param {boolean} [behaviour.silent] ne répond jamais à « uci »
     * @param {string|null} [behaviour.bestmove] coup renvoyé (null = ne répond jamais à « go »)
     * @param {number} [behaviour.goDelayMs] délai avant « bestmove »
     * @param {boolean} [behaviour.answerStop] répondre immédiatement à « stop »
     * @param {string[]} [behaviour.pvBeforeBestmove] lignes « info … pv » envoyées dès « go »
     */
    constructor(behaviour = {}) {
        this.behaviour = { bestmove: 'e7e5', goDelayMs: 5, answerStop: true, ...behaviour };
        this.sent = [];
        this.onmessage = null;
        this.onerror = null;
        this.terminated = false;
        this.pendingGo = [];
    }

    emit(line) {
        if (!this.terminated) setTimeout(() => this.onmessage?.({ data: line }), 0);
    }

    postMessage(line) {
        this.sent.push(line);
        const b = this.behaviour;
        if (line === 'uci' && !b.silent) {
            this.emit('id name FakeFish');
            FAKE_OPTIONS.forEach((o) => this.emit(o));
            this.emit('uciok');
        } else if (line === 'isready' && !b.silent) {
            this.emit('readyok');
        } else if (line.startsWith('go')) {
            (b.pvBeforeBestmove ?? []).forEach((l) => this.emit(l));
            if (b.bestmove !== null) {
                const timer = setTimeout(() => this.emit(`bestmove ${b.bestmove}`), b.goDelayMs);
                this.pendingGo.push(timer);
            }
        } else if (line === 'stop' && b.answerStop && this.pendingGo.length) {
            clearTimeout(this.pendingGo.shift());
            this.emit(`bestmove ${b.bestmove}`);
        }
    }

    /** Simule une erreur du Worker (ex. fichier du moteur introuvable). */
    crash(message = 'fichier introuvable') {
        this.onerror?.({ message });
    }

    terminate() {
        this.terminated = true;
        this.pendingGo.forEach(clearTimeout);
    }
}

/** Le vrai moteur embarqué (voir tools/node-engine.js). */
export { startRealEngine } from '../../tools/node-engine.js';
