/**
 * Client du moteur Stockfish : dialogue UCI avec un Web Worker.
 * Module sans DOM : le Worker est fourni par `createWorker()`, ce qui permet de tester
 * ce module avec Node (faux Worker, ou vrai moteur lancé par tools/stockfish-node.cjs).
 *
 * Protocole (une ligne de texte par message) :
 *   → uci             ← id name …, option name …, uciok
 *   → isready         ← readyok
 *   → setoption name Skill Level value N
 *   → ucinewgame
 *   → position fen <FEN>
 *   → go movetime <ms>   ← info … pv <coups> …   ← bestmove <coup>
 *   → stop            (le moteur répond immédiatement « bestmove » avec le meilleur coup trouvé)
 *
 * Chaque « go » produit exactement un « bestmove ». Les recherches sont donc suivies dans une
 * file : la réponse est attribuée à la recherche la plus ancienne. Une recherche annulée ou déjà
 * terminée par le délai de sécurité garde sa place dans la file, et sa réponse tardive est ignorée.
 */

/** Délai maximal d'initialisation (chargement du WASM compris). */
const DEFAULT_INIT_TIMEOUT_MS = 15000;

export class EngineError extends Error {}

export class EngineClient {
    /**
     * @param {object} options
     * @param {() => {postMessage: Function, terminate: Function, onmessage: ?Function, onerror: ?Function}} options.createWorker
     * @param {number} [options.initTimeoutMs]
     * @param {() => number} [options.now] horloge (injectable pour les tests)
     */
    constructor({ createWorker, initTimeoutMs = DEFAULT_INIT_TIMEOUT_MS, now = () => Date.now() }) {
        this.createWorker = createWorker;
        this.initTimeoutMs = initTimeoutMs;
        this.now = now;
        this.worker = null;
        this.name = null;
        /** @type {Map<string, {type: string, min?: number, max?: number, default?: string}>} */
        this.options = new Map();
        this.failed = false;
        this.initPromise = null;
        this.readyWaiters = [];
        this.searches = []; // file des « go » en attente de leur « bestmove »
        this.uciWaiter = null;
    }

    /**
     * Démarre le Worker et attend « uciok » puis « readyok ». Appels suivants : même promesse
     * (le moteur n'est jamais initialisé deux fois).
     */
    init() {
        if (!this.initPromise) {
            this.initPromise = this.#start();
        }
        return this.initPromise;
    }

    async #start() {
        try {
            this.worker = this.createWorker();
        } catch (error) {
            this.#fail(error);
            throw new EngineError(`Impossible de créer le Worker : ${error.message}`);
        }
        this.worker.onmessage = (event) => this.#onLine(String(event.data ?? event));
        this.worker.onerror = (event) => this.#fail(new EngineError(event?.message || 'erreur du Worker'));

        const handshake = new Promise((resolve, reject) => {
            this.uciWaiter = { resolve, reject };
        }).then(() => this.#waitReady());
        this.worker.postMessage('uci');

        await withTimeout(handshake, this.initTimeoutMs, () => {
            const error = new EngineError(`le moteur n'a pas répondu en ${this.initTimeoutMs / 1000} s`);
            this.#fail(error);
            return error;
        });
        return this.name;
    }

    /** Vrai si le moteur annonce cette option UCI (lue dans sa réponse à « uci »). */
    hasOption(name) {
        return this.options.has(name);
    }

    /**
     * Règle une option après avoir vérifié qu'elle existe et que la valeur est dans les bornes
     * annoncées par le moteur.
     */
    setOption(name, value) {
        const option = this.options.get(name);
        if (!option) {
            throw new EngineError(`Option UCI inconnue de ce moteur : ${name}`);
        }
        if (option.type === 'spin' && (value < option.min || value > option.max)) {
            throw new EngineError(`${name} = ${value} hors des bornes ${option.min}–${option.max}`);
        }
        this.#send(`setoption name ${name} value ${value}`);
    }

    /** Prépare une nouvelle partie (vide la mémoire de la partie précédente). */
    async newGame() {
        this.#send('ucinewgame');
        await this.#waitReady();
    }

    /**
     * Cherche le meilleur coup.
     * @param {object} params
     * @param {string} params.fen position
     * @param {number} params.movetime temps de recherche demandé (ms)
     * @param {number} params.stopAfterMs délai après lequel « stop » est envoyé par sécurité
     * @param {number} params.giveUpAfterMs délai maximal absolu : on rend la main même sans réponse
     * @returns {Promise<{move: string|null, source: 'bestmove'|'timeout-pv'|'timeout'|'cancelled', elapsedMs: number}>}
     */
    search({ fen, movetime, stopAfterMs, giveUpAfterMs }) {
        if (this.failed || !this.worker) {
            return Promise.reject(new EngineError('moteur indisponible'));
        }
        return new Promise((resolve) => {
            const started = this.now();
            const search = { settled: false, lastPvMove: null, resolve: null, timers: [] };
            const finish = (move, source) => {
                if (search.settled) return;
                search.settled = true;
                search.timers.forEach(clearTimeout);
                resolve({ move, source, elapsedMs: this.now() - started });
            };
            search.resolve = finish;
            search.timers.push(setTimeout(() => this.#send('stop'), stopAfterMs));
            search.timers.push(setTimeout(() => {
                // Le moteur n'a pas répondu à temps : meilleur coup déjà annoncé (pv), sinon rien.
                finish(search.lastPvMove, search.lastPvMove ? 'timeout-pv' : 'timeout');
            }, giveUpAfterMs));
            this.searches.push(search);
            this.#send(`position fen ${fen}`);
            this.#send(`go movetime ${movetime}`);
        });
    }

    /** Annule la recherche en cours : elle se termine avec `cancelled`, sa réponse tardive sera ignorée. */
    cancelSearch() {
        const pending = this.searches.filter((s) => !s.settled);
        if (pending.length === 0) return;
        pending.forEach((s) => s.resolve(null, 'cancelled'));
        this.#send('stop');
    }

    /** Arrête définitivement le Worker. */
    terminate() {
        this.cancelSearch();
        this.worker?.terminate();
        this.#fail(new EngineError('moteur arrêté'));
    }

    /* ---------- interne ---------- */

    #send(line) {
        if (!this.failed) this.worker?.postMessage(line);
    }

    #waitReady() {
        return new Promise((resolve, reject) => {
            this.readyWaiters.push({ resolve, reject });
            this.#send('isready');
        });
    }

    #onLine(line) {
        if (line.startsWith('bestmove')) {
            const search = this.searches.shift();
            const move = line.split(/\s+/)[1];
            // (none) = aucune case possible ; une recherche annulée ou expirée ignore la réponse.
            search?.resolve(move && move !== '(none)' ? move : null, 'bestmove');
        } else if (line.startsWith('info') && line.includes(' pv ')) {
            const current = this.searches.find((s) => !s.settled);
            if (current) current.lastPvMove = line.split(' pv ')[1].split(/\s+/)[0];
        } else if (line.startsWith('option name ')) {
            this.#parseOption(line);
        } else if (line.startsWith('id name ')) {
            this.name = line.slice('id name '.length);
        } else if (line === 'uciok') {
            this.uciWaiter?.resolve();
            this.uciWaiter = null;
        } else if (line === 'readyok') {
            this.readyWaiters.shift()?.resolve();
        }
    }

    /** « option name Skill Level type spin default 20 min 0 max 20 » → Map. */
    #parseOption(line) {
        const match = /^option name (.+?) type (\w+)(.*)$/.exec(line);
        if (!match) return;
        const [, name, type, rest] = match;
        const field = (key) => new RegExp(`\\b${key} (\\S+)`).exec(rest)?.[1];
        this.options.set(name, {
            type,
            default: field('default'),
            min: field('min') !== undefined ? Number(field('min')) : undefined,
            max: field('max') !== undefined ? Number(field('max')) : undefined,
        });
    }

    #fail(error) {
        if (this.failed) return;
        this.failed = true;
        this.uciWaiter?.reject(error);
        this.readyWaiters.splice(0).forEach((w) => w.reject(error));
        this.searches.filter((s) => !s.settled).forEach((s) => s.resolve(null, 'cancelled'));
    }
}

/** Rejette la promesse si elle n'aboutit pas dans le délai. */
function withTimeout(promise, ms, makeError) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(makeError()), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
