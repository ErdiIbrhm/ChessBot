/**
 * Socle commun des scénarios navigateur de la phase 8 (responsive, hors ligne, campagne) :
 * démarre le serveur local et Chrome (ou Edge) en mode headless, se connecte au protocole
 * DevTools et fournit des actions de haut niveau (vrais clics souris, lecture de la page,
 * captures d'écran). Aucune dépendance npm.
 *
 * Le scénario historique tests/browser/navigation.mjs garde son propre code (inchangé).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BROWSERS = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const value = await fn();
            if (value) return value;
        } catch { /* pas encore prêt */ }
        await sleep(150);
    }
    throw new Error('délai dépassé');
}

/** Liste de vérifications affichées au fil de l'eau. */
export function createChecklist() {
    const results = [];
    return {
        results,
        check(name, condition, detail = '') {
            results.push({ name, ok: Boolean(condition), detail });
            console.log(`${condition ? '  ✔' : '  ✖'} ${name}${condition || !detail ? '' : `  → ${detail}`}`);
        },
        summary() {
            const failed = results.filter((r) => !r.ok).length;
            console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
            return failed;
        },
    };
}

/**
 * Démarre serveur + navigateur.
 * @param {object} options
 * @param {number} options.port port du serveur local
 * @param {number} options.debugPort port DevTools
 * @param {string[]} [options.browserArgs] arguments supplémentaires du navigateur
 * @param {string} [options.screenshotDir] dossier des captures (facultatif)
 */
export async function launch({ port, debugPort, browserArgs = [], screenshotDir = null }) {
    const browserPath = BROWSERS.find((p) => existsSync(p));
    if (!browserPath) throw new Error('Aucun navigateur trouvé (définir CHROME_PATH)');
    if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });

    const server = spawn(process.execPath, ['tools/server.js', String(port)], { cwd: ROOT, stdio: 'ignore' });
    const profile = mkdtempSync(join(tmpdir(), 'chessbot-p8-'));
    const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`,
        ...browserArgs, 'about:blank'], { stdio: 'ignore' });

    const baseUrl = `http://localhost:${port}/`;
    await waitFor(async () => (await fetch(baseUrl)).ok);
    const target = await waitFor(async () => {
        const list = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
        return list.find((t) => t.type === 'page');
    });

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const pending = new Map();
    const events = { console: [], exceptions: [], requests: [], failed: [], workerRequests: [] };
    let nextId = 0;
    ws.onmessage = (message) => {
        const data = JSON.parse(message.data);
        if (data.id && pending.has(data.id)) {
            pending.get(data.id)(data);
            pending.delete(data.id);
        } else if (data.method === 'Runtime.consoleAPICalled') {
            events.console.push({ type: data.params.type, text: data.params.args.map((a) => a.value).join(' ') });
        } else if (data.method === 'Runtime.exceptionThrown') {
            events.exceptions.push(data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text);
        } else if (data.method === 'Target.attachedToTarget') {
            // Web Worker (Stockfish) : on écoute aussi ses requêtes réseau (le .wasm est chargé par le Worker).
            const { sessionId } = data.params;
            ws.send(JSON.stringify({ id: ++nextId, sessionId, method: 'Network.enable', params: {} }));
            ws.send(JSON.stringify({ id: ++nextId, sessionId, method: 'Runtime.runIfWaitingForDebugger', params: {} }));
        } else if (data.method === 'Network.requestWillBeSent') {
            events.requests.push(data.params.request.url);
            if (data.sessionId) events.workerRequests.push(data.params.request.url);
        } else if (data.method === 'Network.loadingFailed') {
            events.failed.push(data.params.errorText);
        }
    };
    await new Promise((r) => { ws.onopen = r; });
    const send = (method, params = {}) => new Promise((r) => {
        const id = ++nextId;
        pending.set(id, r);
        ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });

    const evaluate = async (expression, awaitPromise = false) => {
        const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
        return reply.result.result.value;
    };

    const page = {
        baseUrl,
        browserPath,
        events,
        send,
        evaluate,
        async viewport(width, height, mobile = false) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
            await sleep(150);
        },
        async open(path = '?test') {
            await send('Page.navigate', { url: `${baseUrl}${path}` });
            await waitFor(async () => (await evaluate("document.readyState")) === 'complete'
                && (await evaluate("[...document.querySelectorAll('.screen')].some(s => !s.hidden)")));
        },
        async click(selector) {
            const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
                if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
                return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
            if (!rect) throw new Error(`élément introuvable : ${selector}`);
            for (const type of ['mousePressed', 'mouseReleased']) {
                await send('Input.dispatchMouseEvent', { type, x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
            }
            await sleep(250);
        },
        screen: () => evaluate("[...document.querySelectorAll('.screen')].filter(s => !s.hidden).map(s => s.dataset.screen).join()"),
        async screenshot(name) {
            if (!screenshotDir) return;
            const shot = await send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(join(screenshotDir, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
        },
        async close() {
            ws.close();
            browser.kill();
            server.kill();
            await sleep(500);
            try { rmSync(profile, { recursive: true, force: true }); } catch { /* profil verrouillé */ }
        },
    };
    return page;
}

/* ---------- Actions ChessBot communes ---------- */

/** Ouvre une partie depuis n'importe quel écran (couleur 'w'/'b', niveau 'easy'/'medium'/'hard'). */
export async function newGame(page, color, level) {
    const screen = await page.screen();
    if (screen === 'game') {
        await page.click('#btn-abandon');
        await page.click('#btn-abandon-confirm');
    }
    if ((await page.screen()) === 'end') await page.click('#btn-end-menu');
    if ((await page.screen()) === 'quit') await page.click('#btn-quit-back');
    if ((await page.screen()) === 'menu') await page.click('#btn-new-game');
    await page.click(`input[name="playerColor"][value="${color}"] ~ .choice__label`);
    await page.click(`input[name="difficulty"][value="${level}"] ~ .choice__label`);
    await page.click('#btn-config-start');
    await waitFor(() => page.evaluate("[...document.querySelectorAll('#board .piece')].every(p => p.complete && p.naturalWidth > 0)"));
}

/** Coup du joueur au clic (« e2e4 »). */
export async function playerMove(page, lan) {
    await page.click(`#board [data-square="${lan.slice(0, 2)}"]`);
    await page.click(`#board [data-square="${lan.slice(2, 4)}"]`);
}

export const historyText = (page) => page.evaluate(`[...document.querySelectorAll('#history-list .history-row')]
    .map(r => [...r.children].map(c => c.textContent).join('|')).join(' / ')`);
export const statusText = (page) => page.evaluate("document.querySelector('#game-status .status-bar__text').textContent");
export const robotInfo = (page) => page.evaluate('window.chessbotTest.robotInfo()');
export const resultText = (page) => page.evaluate(`['result-title', 'result-winner', 'result-reason', 'result-score']
    .map((id) => document.getElementById(id).textContent).join('|')`);

/** Attend que le robot ait fini de réfléchir. */
export async function waitRobot(page, ms = 7000) {
    await waitFor(async () => !(await robotInfo(page)).thinking && !(await statusText(page)).includes('réfléchit'), ms)
        .catch(() => {});
}

/** Les pièces affichées correspondent-elles exactement à la FEN de Chess.js ? */
export async function boardMatchesChessJs(page) {
    return page.evaluate(`(() => {
        const fen = window.chessbotTest.fen().split(' ')[0];
        const real = {};
        fen.split('/').forEach((row, r) => { let f = 0; for (const ch of row) {
            if (/\\d/.test(ch)) { f += Number(ch); continue; }
            real['abcdefgh'[f] + (8 - r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; } });
        const shown = {};
        document.querySelectorAll('#board .piece').forEach(p => { shown[p.closest('.square').dataset.square] = p.dataset.piece; });
        return JSON.stringify(Object.entries(shown).sort()) === JSON.stringify(Object.entries(real).sort());
    })()`);
}
