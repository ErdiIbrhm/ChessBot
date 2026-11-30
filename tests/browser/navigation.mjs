/**
 * Test de bout en bout dans un vrai navigateur (Chrome ou Edge en mode headless).
 *
 *   npm run test:browser            → exécute le scénario
 *   npm run test:browser -- <dossier> → enregistre aussi des captures d'écran dans <dossier>
 *
 * Le script démarre le serveur local, pilote le navigateur via le protocole DevTools
 * (vrais clics souris et touches clavier), vérifie la navigation entre les écrans,
 * l'état de la configuration, la boîte de dialogue d'abandon, l'absence d'erreur
 * JavaScript et l'absence de requête hors de localhost.
 *
 * Navigateur : variable d'environnement CHROME_PATH, sinon emplacements Windows usuels.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SERVER_PORT = 8081;
const DEBUG_PORT = 9334;
const BASE_URL = `http://localhost:${SERVER_PORT}/`;
const SCREENSHOT_DIR = process.argv[2] ? resolve(process.argv[2]) : null;
const ACCENT = 'rgb(200, 150, 62)'; // --color-accent

const BROWSER_CANDIDATES = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

function check(name, condition, detail = '') {
    results.push({ name, ok: Boolean(condition), detail });
    console.log(`${condition ? '  ✔' : '  ✖'} ${name}${condition || !detail ? '' : `  → ${detail}`}`);
}

async function waitFor(fn, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const value = await fn();
            if (value) return value;
        } catch { /* pas encore prêt */ }
        await sleep(200);
    }
    throw new Error('délai dépassé');
}

/* ---------- Connexion DevTools ---------- */

async function connect() {
    const target = await waitFor(async () => {
        const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
        return list.find((t) => t.type === 'page');
    });
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const pending = new Map();
    const events = { console: [], exceptions: [], requests: [] };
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
        } else if (data.method === 'Network.requestWillBeSent') {
            events.requests.push(data.params.request.url);
        }
    };
    await new Promise((r) => { ws.onopen = r; });

    const send = (method, params = {}) => new Promise((r) => {
        const id = ++nextId;
        pending.set(id, r);
        ws.send(JSON.stringify({ id, method, params }));
    });
    return { ws, send, events };
}

/* ---------- Scénario ---------- */

async function run({ send, events }) {
    const evaluate = async (expression) =>
        (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
    const visibleScreens = () =>
        evaluate("[...document.querySelectorAll('.screen')].filter(s => !s.hidden).map(s => s.dataset.screen).join(',')");
    const setViewport = (width, height) =>
        send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

    /** Vrai clic souris au centre de l'élément. */
    async function click(selector) {
        const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
            el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
        for (const type of ['mousePressed', 'mouseReleased']) {
            await send('Input.dispatchMouseEvent', { type, x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
        }
        await sleep(250); // laisse finir les transitions CSS (0,15 s) avant de vérifier les styles
    }

    async function press(key, code = key, keyCode = 0) {
        for (const type of ['keyDown', 'keyUp']) {
            await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: keyCode });
        }
        await sleep(80);
    }

    async function screenshot(name) {
        if (!SCREENSHOT_DIR) return;
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(SCREENSHOT_DIR, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
    }

    const formValue = (name) => evaluate(`new FormData(document.getElementById('config-form')).get('${name}')`);
    const cardBorder = (name, value) => evaluate(`getComputedStyle(document.querySelector(
        'input[name="${name}"][value="${value}"]').closest('.choice')).borderTopColor`);
    const choice = (name, value) => `input[name="${name}"][value="${value}"] ~ .choice__label`;

    await send('Runtime.enable');
    await send('Network.enable');
    await setViewport(1280, 800);
    await send('Page.navigate', { url: BASE_URL });
    await waitFor(async () => (await visibleScreens()) === 'menu');
    await waitFor(() => events.console.some((c) => c.text.includes('Stockfish')), 15000).catch(() => {});

    console.log('\nMenu principal');
    check('seul le menu est affiché au démarrage', (await visibleScreens()) === 'menu');
    check('titre « ChessBot » et bouton Nouvelle partie présents',
        (await evaluate("document.getElementById('menu-title').textContent")) === 'ChessBot');
    check('mention hors ligne et version',
        (await evaluate("document.querySelector('.menu__footer').textContent")).includes('Fonctionne hors ligne · version 1.0'));
    await screenshot('1-menu');

    console.log('\nQuitter');
    await click('#btn-quit');
    check('Quitter affiche l\'écran « Au revoir »', (await visibleScreens()) === 'quit');
    check('message « vous pouvez fermer cet onglet »',
        (await evaluate("document.querySelector('[data-screen=quit]').textContent")).includes('fermer cet onglet'));
    check('la page n\'a pas été fermée ni rechargée', (await evaluate('typeof window.__reloadMarker')) === 'undefined'
        && (await evaluate('(window.__reloadMarker = 1)')) === 1);
    await screenshot('6-quitter');
    await click('#btn-quit-back');
    check('« Retour au menu » revient au menu', (await visibleScreens()) === 'menu');

    console.log('\nConfiguration');
    await click('#btn-new-game');
    check('Nouvelle partie ouvre la configuration', (await visibleScreens()) === 'config');
    check('le focus est placé sur le titre de l\'écran',
        (await evaluate('document.activeElement.id')) === 'config-title');
    check('présélection Blancs + Moyen', (await formValue('playerColor')) === 'w' && (await formValue('difficulty')) === 'medium');
    check('option sélectionnée encadrée en or', (await cardBorder('playerColor', 'w')) === ACCENT
        && (await cardBorder('playerColor', 'b')) !== ACCENT);
    await screenshot('2-configuration');

    await click(choice('playerColor', 'b'));
    check('clic sur Noirs → Noirs sélectionné', (await formValue('playerColor')) === 'b');
    check('la bordure or passe sur Noirs', (await cardBorder('playerColor', 'b')) === ACCENT
        && (await cardBorder('playerColor', 'w')) !== ACCENT);
    await click(choice('difficulty', 'easy'));
    check('clic sur Facile → Facile sélectionné', (await formValue('difficulty')) === 'easy');
    await click(choice('difficulty', 'hard'));
    check('clic sur Difficile → Difficile sélectionné', (await formValue('difficulty')) === 'hard');
    check('une seule difficulté cochée',
        (await evaluate("document.querySelectorAll('input[name=difficulty]:checked').length")) === 1);
    check('descriptions des niveaux conformes à la maquette',
        (await evaluate("[...document.querySelectorAll('.choice__hint')].map(e => e.textContent).join('|')"))
            === 'Réflexion légère|Réflexion moyenne|Réflexion profonde');

    await evaluate("document.querySelector('input[name=playerColor][value=b]').focus()");
    await press('ArrowLeft', 'ArrowLeft', 37);
    check('clavier : flèche gauche → Blancs', (await formValue('playerColor')) === 'w');
    await press('ArrowRight', 'ArrowRight', 39);
    check('clavier : flèche droite → Noirs', (await formValue('playerColor')) === 'b');
    await screenshot('2b-configuration-noirs-difficile');

    await click('#btn-config-back');
    check('Retour revient au menu', (await visibleScreens()) === 'menu');
    await click('#btn-new-game');
    check('Retour n\'enregistre pas : la configuration rouvre sur Blancs + Moyen',
        (await formValue('playerColor')) === 'w' && (await formValue('difficulty')) === 'medium');

    console.log('\nCommencer → Partie');
    await click(choice('playerColor', 'b'));
    await click(choice('difficulty', 'hard'));
    await click('#btn-config-start');
    check('Commencer ouvre l\'écran Partie', (await visibleScreens()) === 'game');
    check('pastille d\'en-tête : « Vous : Noirs · Niveau : Difficile »',
        (await evaluate("document.getElementById('game-info').textContent")) === 'Vous : Noirs · Niveau : Difficile');
    check('bouton Pause désactivé (phase 7)', await evaluate("document.getElementById('btn-pause').disabled"));
    check('zones prévues présentes (échiquier, captures, historique, statut)', await evaluate(
        "['board','captured-by-robot','captured-by-player','history-list','game-status'].every(id => document.getElementById(id))"));
    const layout = await evaluate(`({
        side: document.querySelector('.game-layout__side').offsetWidth,
        board: document.getElementById('board').offsetWidth,
        history: document.querySelector('.panel--history').offsetWidth })`);
    check('dimensions de la maquette à 1280 px (240 / 560 / 300)',
        layout.side === 240 && layout.board === 560 && layout.history === 300, JSON.stringify(layout));
    await screenshot('3-partie');

    console.log('\nAbandon');
    await click('#btn-abandon');
    check('Abandonner ouvre la confirmation', await evaluate("document.getElementById('dialog-abandon').open"));
    check('le focus est sur « Annuler » (choix sans risque)', (await evaluate('document.activeElement.id')) === 'btn-abandon-cancel');
    await screenshot('5-abandon');
    await press('Escape', 'Escape', 27);
    check('Échap ferme la confirmation sans abandonner',
        !(await evaluate("document.getElementById('dialog-abandon').open")) && (await visibleScreens()) === 'game');
    await click('#btn-abandon');
    await click('#btn-abandon-cancel');
    check('Annuler ferme la confirmation sans abandonner',
        !(await evaluate("document.getElementById('dialog-abandon').open")) && (await visibleScreens()) === 'game');
    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    check('confirmer l\'abandon ouvre la Fin de partie', (await visibleScreens()) === 'end');
    const result = await evaluate(`['result-title','result-reason','result-score','result-level']
        .map(id => document.getElementById(id).textContent).join('|')`);
    check('résultat : DÉFAITE | Abandon du joueur | 1 – 0 | Difficile · vous jouiez les Noirs',
        result === 'DÉFAITE|Abandon du joueur|1 – 0|Difficile · vous jouiez les Noirs', result);
    await screenshot('4-fin-de-partie');

    console.log('\nFin de partie');
    await click('#btn-restart');
    check('Recommencer relance l\'écran Partie avec les mêmes paramètres', (await visibleScreens()) === 'game'
        && (await evaluate("document.getElementById('game-info').textContent")) === 'Vous : Noirs · Niveau : Difficile');
    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    await click('#btn-end-menu');
    check('Menu principal revient au menu', (await visibleScreens()) === 'menu');
    await click('#btn-new-game');
    check('la configuration se souvient des derniers choix validés (Noirs + Difficile)',
        (await formValue('playerColor')) === 'b' && (await formValue('difficulty')) === 'hard');

    console.log('\nAffichage réduit (1024 × 768)');
    await setViewport(1024, 768);
    const noHorizontalScroll = () => evaluate('document.documentElement.scrollWidth <= window.innerWidth');
    check('configuration : pas de défilement horizontal', await noHorizontalScroll());
    await click('#btn-config-start');
    check('partie : pas de défilement horizontal', await noHorizontalScroll());
    await screenshot('3b-partie-1024');
    await setViewport(1280, 800);

    console.log('\nQualité');
    check('aucune exception JavaScript', events.exceptions.length === 0, events.exceptions.join(' / '));
    const errors = events.console.filter((c) => c.type === 'error');
    check('aucune erreur dans la console', errors.length === 0, errors.map((e) => e.text).join(' / '));
    check('diagnostic : Chess.js et Stockfish prêts (console)',
        events.console.some((c) => c.text.includes('Chess.js chargé'))
        && events.console.some((c) => c.text.includes('prêt dans un Web Worker')));
    const external = events.requests.filter((url) => !url.startsWith(BASE_URL) && !url.startsWith('data:'));
    check('aucune requête hors de localhost', external.length === 0, external.join(', '));
    check('aucun rechargement de page pendant tout le parcours', (await evaluate('window.__reloadMarker')) === 1);
}

/* ---------- Lancement ---------- */

async function main() {
    const browserPath = BROWSER_CANDIDATES.find((p) => existsSync(p));
    if (!browserPath) {
        console.error('Aucun navigateur trouvé. Définissez CHROME_PATH.');
        process.exit(2);
    }
    if (SCREENSHOT_DIR) mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const server = spawn(process.execPath, ['tools/server.js', String(SERVER_PORT)], { cwd: ROOT, stdio: 'ignore' });
    const profile = mkdtempSync(join(tmpdir(), 'chessbot-test-'));
    const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
        'about:blank'], { stdio: 'ignore' });

    let connection;
    try {
        await waitFor(async () => (await fetch(BASE_URL)).ok);
        connection = await connect();
        console.log(`Navigateur : ${browserPath}`);
        await run(connection);
    } catch (error) {
        check('le scénario s\'exécute jusqu\'au bout', false, error.stack);
    } finally {
        connection?.ws.close();
        browser.kill();
        server.kill();
        await sleep(500);
        try { rmSync(profile, { recursive: true, force: true }); } catch { /* profil encore verrouillé */ }
    }

    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
    process.exit(failed ? 1 : 0);
}

main();
