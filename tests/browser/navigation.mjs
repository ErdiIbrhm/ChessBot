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

    /** État complet de l'échiquier affiché, lu dans la page. */
    const boardReport = () => evaluate(`(() => {
        const board = document.getElementById('board');
        const squares = [...board.querySelectorAll('.square')];
        const rows = [...board.querySelectorAll('.board__row')].map(r => [...r.children].map(c => c.dataset.square));
        const pieces = [...board.querySelectorAll('.piece')];
        return {
            orientation: board.dataset.orientation,
            squareCount: squares.length,
            uniqueSquares: new Set(squares.map(s => s.dataset.square)).size,
            rows,
            pieceCount: pieces.length,
            white: pieces.filter(p => p.dataset.piece[0] === 'w').length,
            black: pieces.filter(p => p.dataset.piece[0] === 'b').length,
            placement: Object.fromEntries(pieces.map(p => [p.closest('.square').dataset.square, p.dataset.piece])),
            allLoaded: pieces.every(p => p.complete && p.naturalWidth > 0),
            localSources: pieces.every(p => new URL(p.src).pathname.startsWith('/assets/pieces/cburnett/')),
            files: [...board.querySelectorAll('.coord--file')].map(c => c.textContent).join(''),
            ranks: [...board.querySelectorAll('.coord--rank')].map(c => c.textContent).join(''),
            lightColor: getComputedStyle(board.querySelector('[data-square="h1"]')).backgroundColor,
            darkColor: getComputedStyle(board.querySelector('[data-square="a1"]')).backgroundColor,
            e1Label: board.querySelector('[data-square="e1"]').getAttribute('aria-label'),
            boardRect: (() => { const r = board.getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
            squareSize: squares[0].getBoundingClientRect().width,
        };
    })()`);
    const waitForPieces = () => waitFor(async () => (await boardReport()).allLoaded, 5000).catch(() => false);
    const START = Object.fromEntries([
        ...'abcdefgh'.split('').map(f => [`${f}2`, 'wp']), ...'abcdefgh'.split('').map(f => [`${f}7`, 'bp']),
        ['a1', 'wr'], ['b1', 'wn'], ['c1', 'wb'], ['d1', 'wq'], ['e1', 'wk'], ['f1', 'wb'], ['g1', 'wn'], ['h1', 'wr'],
        ['a8', 'br'], ['b8', 'bn'], ['c8', 'bb'], ['d8', 'bq'], ['e8', 'bk'], ['f8', 'bb'], ['g8', 'bn'], ['h8', 'br'],
    ]);
    /* --- Aides phase 4 : lecture de l'échiquier et accès de test --- */
    const squaresWith = (cls) => evaluate(`[...document.querySelectorAll('#board .${cls}')].map(e => e.dataset.square).sort().join(',')`);
    const pieceOn = (square) => evaluate(`document.querySelector('#board [data-square="${square}"] .piece')?.dataset.piece ?? null`);
    const statusText = () => evaluate("document.querySelector('#game-status .status-bar__text').textContent");
    const clickSquare = (square) => click(`#board [data-square="${square}"]`);
    const startFromFen = async (fen) => { await evaluate(`window.chessbotTest.startFromFen(${JSON.stringify(fen)})`); await waitForPieces(); };
    const opponentMove = (from, to) => evaluate(`window.chessbotTest.playOpponentMove({ from: '${from}', to: '${to}' })`);
    /** Pièces décrites par une FEN (partie « placement »), pour comparer avec l'affichage. */
    function fenPlacement(fen) {
        const placement = {};
        fen.split(' ')[0].split('/').forEach((row, r) => {
            let file = 0;
            for (const ch of row) {
                if (/\d/.test(ch)) { file += Number(ch); continue; }
                const color = ch === ch.toUpperCase() ? 'w' : 'b';
                placement[`${'abcdefgh'[file]}${8 - r}`] = `${color}${ch.toLowerCase()}`;
                file += 1;
            }
        });
        return placement;
    }
    /* --- Aides phase 5 : panneaux --- */
    const historyText = () => evaluate(`[...document.querySelectorAll('#history-list .history-row')]
        .map(r => [...r.children].map(c => c.textContent).join('|')).join(' / ')`);
    const capturedOn = (id) => evaluate(`[...document.querySelectorAll('#${id} .captured-piece')]
        .map(i => i.dataset.piece + (i.complete && i.naturalWidth > 0 ? '' : '(non chargé)')).join(',')`);
    const textOf = (id) => evaluate(`document.getElementById('${id}').textContent`);
    const statusDetail = () => evaluate("document.querySelector('#game-status .status-bar__detail').textContent");
    const statusLight = () => evaluate("getComputedStyle(document.querySelector('#game-status .status-bar__light')).backgroundColor");
    /** Coup du joueur au clic (case de départ puis d'arrivée). */
    const playerMove = async (lan) => { await clickSquare(lan.slice(0, 2)); await clickSquare(lan.slice(2, 4)); };

    const displayMatchesChessJs = async () => {
        const shown = (await boardReport()).placement;
        const real = fenPlacement(await evaluate('window.chessbotTest.fen()'));
        return JSON.stringify(Object.entries(shown).sort()) === JSON.stringify(Object.entries(real).sort());
    };

    const samePlacement = (placement) => Object.keys(START).length === Object.keys(placement).length
        && Object.entries(START).every(([sq, pc]) => placement[sq] === pc);

    await send('Runtime.enable');
    await send('Network.enable');
    await setViewport(1280, 800);
    await send('Page.navigate', { url: `${BASE_URL}?test` }); // ?test active window.chessbotTest
    await waitFor(async () => (await visibleScreens()) === 'menu');
    await waitFor(() => events.console.some((c) => c.text.includes('Stockfish')), 15000).catch(() => {});
    // Phases 2 à 5 : robot désactivé, l'adversaire est joué à la main (accès de test).
    // Le vrai robot Stockfish est testé dans la section « Robot Stockfish (phase 6) ».
    await evaluate('window.chessbotTest.setRobotEnabled(false)');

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
    check('bouton Pause actif, libellé « Pause »', !(await evaluate("document.getElementById('btn-pause').disabled"))
        && (await evaluate("document.getElementById('btn-pause').textContent")) === 'Pause');
    check('zones prévues présentes (échiquier, captures, historique, statut)', await evaluate(
        "['board','captured-by-robot','captured-by-player','history-list','game-status'].every(id => document.getElementById(id))"));
    const layout = await evaluate(`({
        side: document.querySelector('.game-layout__side').offsetWidth,
        board: document.getElementById('board').offsetWidth,
        history: document.querySelector('.panel--history').offsetWidth })`);
    check('dimensions de la maquette à 1280 px (240 / 560 / 300)',
        layout.side === 240 && layout.board === 560 && layout.history === 300, JSON.stringify(layout));
    await waitForPieces();
    await screenshot('3-partie');

    console.log('\nÉchiquier — joueur avec les Noirs');
    let board = await boardReport();
    check('64 cases distinctes', board.squareCount === 64 && board.uniqueSquares === 64);
    check('32 pièces : 16 blanches, 16 noires', board.pieceCount === 32 && board.white === 16 && board.black === 16);
    check('position initiale exacte (chaque pièce sur sa case)', samePlacement(board.placement));
    check('les 32 SVG sont chargés depuis assets/pieces/cburnett/', board.allLoaded && board.localSources);
    check('orientation Noirs : h1 en haut à gauche, a8 en bas à droite',
        board.orientation === 'b' && board.rows[0][0] === 'h1' && board.rows[7][7] === 'a8');
    check('orientation Noirs : pièces noires en bas', board.rows[7].every(sq => board.placement[sq]?.[0] === 'b')
        && board.rows[0].every(sq => board.placement[sq]?.[0] === 'w'));
    check('coordonnées Noirs : h → a en bas, 1 → 8 à gauche', board.files === 'hgfedcba' && board.ranks === '12345678',
        `${board.files} / ${board.ranks}`);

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

    console.log('\nÉchiquier — joueur avec les Blancs');
    await click(choice('playerColor', 'w'));
    await click('#btn-config-start');
    await waitForPieces();
    board = await boardReport();
    check('orientation Blancs : a8 en haut à gauche, h1 en bas à droite',
        board.orientation === 'w' && board.rows[0][0] === 'a8' && board.rows[7][7] === 'h1');
    check('orientation Blancs : pièces blanches en bas', board.rows[7].every(sq => board.placement[sq]?.[0] === 'w')
        && board.rows[6].every(sq => board.placement[sq] === 'wp'));
    check('coordonnées Blancs : a → h en bas, 8 → 1 à gauche', board.files === 'abcdefgh' && board.ranks === '87654321',
        `${board.files} / ${board.ranks}`);
    check('retourner l\'échiquier ne change pas la position réelle', samePlacement(board.placement));
    check('couleurs des cases de la maquette (#ebd7b2 / #a97b50)',
        board.lightColor === 'rgb(235, 215, 178)' && board.darkColor === 'rgb(169, 123, 80)',
        `${board.lightColor} / ${board.darkColor}`);
    check('échiquier 560 × 560, cases de 70 px à 1280 × 800',
        board.boardRect.w === 560 && board.boardRect.h === 560 && board.squareSize === 70, JSON.stringify(board.boardRect));
    check('case lisible par les lecteurs d\'écran (« e1, roi blanc »)', board.e1Label === 'e1, roi blanc');
    await screenshot('3c-echiquier-blancs');

    console.log('\nÉtats visuels préparés (aperçu, sans logique de jeu)');
    await evaluate(`(() => {
        const sq = (s) => document.querySelector('[data-square="' + s + '"]');
        sq('e2').classList.add('square--selected');
        ['e7', 'e5'].forEach(s => sq(s).classList.add('square--last-move'));
        ['e3', 'e4'].forEach(s => sq(s).classList.add('square--move'));
        sq('d7').classList.add('square--capture');
    })()`);
    const states = await evaluate(`(() => {
        const st = (s, pseudo) => getComputedStyle(document.querySelector('[data-square="' + s + '"]'), pseudo);
        return {
            selected: st('e2').backgroundImage, lastMove: st('e7').backgroundImage,
            dot: st('e3', '::after').backgroundColor, dotWidth: st('e3', '::after').width,
            ring: st('d7', '::after').borderTopColor, ringWidth: st('d7', '::after').borderTopWidth,
        };
    })()`);
    check('case sélectionnée : jaune 70 %', states.selected.includes('rgba(242, 201, 76, 0.7)'), states.selected);
    check('dernier coup : jaune 55 %', states.lastMove.includes('rgba(232, 212, 77, 0.55)'), states.lastMove);
    check('coup possible : point vert 55 % d\'environ 22 px', states.dot === 'rgba(47, 107, 70, 0.55)'
        && Math.abs(parseFloat(states.dotWidth) - 22) < 1, `${states.dot} ${states.dotWidth}`);
    check('capture possible : anneau rouge d\'environ 6 px', states.ring === 'rgb(192, 57, 43)'
        && Math.abs(parseFloat(states.ringWidth) - 6) < 0.5, `${states.ring} ${states.ringWidth}`);
    await screenshot('3d-etats-visuels');
    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    await click('#btn-end-menu');
    await click('#btn-new-game');

    console.log('\nJeu — sélection et coups (joueur Blancs)');
    await click('#btn-config-start');
    await waitForPieces();
    check('statut « À votre tour » au début (Blancs)', (await statusText()) === 'À votre tour');
    await clickSquare('e2');
    check('clic sur e2 : case sélectionnée', (await squaresWith('square--selected')) === 'e2');
    check('coups légaux affichés : e3, e4 (points)', (await squaresWith('square--move')) === 'e3,e4'
        && (await squaresWith('square--capture')) === '');
    await screenshot('4a-selection');
    await clickSquare('g1');
    check('clic sur une autre pièce : la sélection change (g1 → f3, h3)', (await squaresWith('square--selected')) === 'g1'
        && (await squaresWith('square--move')) === 'f3,h3');
    await clickSquare('g1');
    check('clic sur la même case : désélection', (await squaresWith('square--selected')) === ''
        && (await squaresWith('square--move')) === '');
    await clickSquare('e7');
    check('clic sur une pièce adverse : rien n\'est sélectionné', (await squaresWith('square--selected')) === '');
    await clickSquare('e2');
    await clickSquare('e5');
    check('coup illégal e2 → e5 refusé (rien ne bouge, sélection effacée)', (await pieceOn('e2')) === 'wp'
        && (await pieceOn('e5')) === null && (await squaresWith('square--selected')) === '');
    await clickSquare('e2');
    await clickSquare('e4');
    check('coup e2 → e4 joué : pièce déplacée', (await pieceOn('e4')) === 'wp' && (await pieceOn('e2')) === null);
    check('dernier coup mis en évidence (e2, e4)', (await squaresWith('square--last-move')) === 'e2,e4');
    check('changement de joueur : « Tour du robot »', (await statusText()) === 'Tour du robot');
    await clickSquare('d2');
    check('tour du robot : le joueur ne peut rien sélectionner', (await squaresWith('square--selected')) === '');
    await opponentMove('d7', 'd5');
    check('après le coup adverse : « À votre tour », dernier coup d7-d5', (await statusText()) === 'À votre tour'
        && (await squaresWith('square--last-move')) === 'd5,d7');
    await clickSquare('e4');
    check('capture possible affichée (anneau sur d5), avance sur e5', (await squaresWith('square--capture')) === 'd5'
        && (await squaresWith('square--move')) === 'e5');
    await screenshot('4b-capture-possible');
    await clickSquare('d5');
    board = await boardReport();
    check('capture e4 × d5 : 31 pièces, pion blanc en d5', board.pieceCount === 31 && board.placement.d5 === 'wp');
    check('affichage identique à l\'état Chess.js', await displayMatchesChessJs());
    check('historique mis à jour : « 1.|e2-e4|d7-d5 / 2.|e4xd5| »', (await historyText()) === '1.|e2-e4|d7-d5 / 2.|e4xd5|',
        await historyText());
    check('pion noir affiché dans « Capturées par le joueur », rien côté robot',
        (await capturedOn('captured-by-player')) === 'bp' && (await capturedOn('captured-by-robot')) === '');
    check('avantage matériel : joueur +1, robot −1', (await textOf('advantage-player')) === 'Avantage matériel : +1'
        && (await textOf('advantage-robot')) === 'Avantage matériel : −1');
    check('tour du robot (robot désactivé pour ce test) : précision « mode test » affichée', (await statusText()) === 'Tour du robot'
        && (await statusDetail()).includes('mode test'));

    console.log('\nJeu — clavier');
    await startFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    check('une seule case atteignable par Tab (e1)',
        (await evaluate("[...document.querySelectorAll('#board .square[tabindex=\"0\"]')].map(e => e.dataset.square).join()")) === 'e1');
    await evaluate("document.querySelector('#board [data-square=\"e1\"]').focus()");
    await press('ArrowUp', 'ArrowUp', 38);
    check('flèche haut : focus sur e2', (await evaluate('document.activeElement.dataset.square')) === 'e2');
    await press('Enter', 'Enter', 13);
    check('Entrée : e2 sélectionnée', (await squaresWith('square--selected')) === 'e2');
    await press('ArrowUp', 'ArrowUp', 38);
    await press('ArrowUp', 'ArrowUp', 38);
    await press(' ', 'Space', 32);
    check('Espace sur e4 : coup joué au clavier', (await pieceOn('e4')) === 'wp');

    console.log('\nRègles particulières (positions de test)');
    await startFromFen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
    await clickSquare('e1');
    check('roque : g1 et c1 proposés au roi', (await squaresWith('square--move')) === 'c1,d1,f1,g1');
    await clickSquare('g1');
    check('petit roque : roi g1, tour f1', (await pieceOn('g1')) === 'wk' && (await pieceOn('f1')) === 'wr' && (await pieceOn('h1')) === null);
    await startFromFen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
    await clickSquare('e1');
    await clickSquare('c1');
    check('grand roque : roi c1, tour d1', (await pieceOn('c1')) === 'wk' && (await pieceOn('d1')) === 'wr' && (await pieceOn('a1')) === null);

    await startFromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    await opponentMove('d7', 'd5');
    await clickSquare('e5');
    check('prise en passant proposée (anneau de capture sur d6)', (await squaresWith('square--capture')) === 'd6');
    await clickSquare('d6');
    check('prise en passant : pion blanc d6, pion noir d5 retiré', (await pieceOn('d6')) === 'wp' && (await pieceOn('d5')) === null);
    check('affichage identique à l\'état Chess.js (prise en passant)', await displayMatchesChessJs());

    await startFromFen('4k3/8/8/8/8/5B2/3P1P2/r3K3 w - - 0 1');
    check('échec : roi e1 signalé, statut « Échec ! À votre tour »', (await squaresWith('square--check')) === 'e1'
        && (await statusText()) === 'Échec ! À votre tour');
    await clickSquare('d2');
    check('en échec : le pion d2 n\'a aucun coup (ne pare pas)', (await squaresWith('square--move')) === '');
    await clickSquare('f3');
    check('en échec : le fou ne peut que s\'interposer en d1', (await squaresWith('square--move')) === 'd1');
    await screenshot('4c-echec');

    await startFromFen('4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1');
    await clickSquare('e2');
    check('pièce clouée : aucun coup affiché', (await squaresWith('square--move')) === '' && (await squaresWith('square--capture')) === '');

    console.log('\nPromotion');
    // Pion noir en h2 : après la promotion, le matériel reste suffisant et la partie continue.
    await startFromFen('8/4P3/8/8/8/8/k6p/4K3 w - - 0 1');
    await clickSquare('e7');
    await clickSquare('e8');
    const promotionOpen = () => evaluate("document.getElementById('dialog-promotion').open");
    check('pion sur la dernière rangée : choix de promotion ouvert', await promotionOpen());
    const promoImages = await evaluate(`[...document.querySelectorAll('#dialog-promotion [data-promotion]')].map(b =>
        b.dataset.promotion + ':' + new URL(b.querySelector('img').src).pathname.split('/').pop() + ':' + (b.querySelector('img').naturalWidth > 0) + ':' + b.textContent.trim()).join('|')`);
    check('4 choix avec les pièces blanches : Dame, Tour, Fou, Cavalier', promoImages
        === 'q:wQ.svg:true:Dame|r:wR.svg:true:Tour|b:wB.svg:true:Fou|n:wN.svg:true:Cavalier', promoImages);
    check('focus sur « Dame » à l\'ouverture', (await evaluate('document.activeElement.dataset.promotion')) === 'q');
    await screenshot('4d-promotion');
    await press('Escape', 'Escape', 27);
    check('Échap annule : pion toujours en e7, rien en e8', !(await promotionOpen())
        && (await pieceOn('e7')) === 'wp' && (await pieceOn('e8')) === null && (await statusText()) === 'À votre tour');
    check('après annulation, le pion reste sélectionné avec sa destination', (await squaresWith('square--selected')) === 'e7'
        && (await squaresWith('square--move')) === 'e8');
    await clickSquare('e8');
    await click('#dialog-promotion [data-promotion="n"]');
    check('choix « Cavalier » : cavalier blanc en e8', !(await promotionOpen()) && (await pieceOn('e8')) === 'wn'
        && (await pieceOn('e7')) === null);
    check('après la promotion : tour du robot', (await statusText()) === 'Tour du robot');
    check('affichage identique à l\'état Chess.js (promotion)', await displayMatchesChessJs());
    await startFromFen('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    await clickSquare('e7');
    await clickSquare('e8');
    await click('#dialog-promotion [data-promotion="n"]');
    check('promotion en cavalier contre roi seul : nulle par matériel insuffisant détectée',
        (await statusText()) === 'Partie terminée : nulle par matériel insuffisant');

    console.log('\nHistorique, captures et statut — partie de l\'Opéra (17 coups, au clic)');
    await startFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    check('nouvelle partie : historique vide, message affiché, captures vides, égalité',
        (await historyText()) === '' && !(await evaluate("document.getElementById('history-empty').hidden"))
        && (await capturedOn('captured-by-player')) === '' && (await capturedOn('captured-by-robot')) === ''
        && (await textOf('advantage-player')) === 'Avantage matériel : égalité');
    check('voyant vert « À votre tour »', (await statusLight()) === 'rgb(79, 157, 107)', await statusLight());
    const OPERA = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'c8g4', 'd4e5', 'g4f3', 'd1f3', 'd6e5', 'f1c4', 'g8f6',
        'f3b3', 'd8e7', 'b1c3', 'c7c6', 'c1g5', 'b7b5', 'c3b5', 'c6b5', 'c4b5', 'b8d7', 'e1c1', 'a8d8', 'd1d7', 'd8d7',
        'h1d1', 'e7e6', 'b5d7', 'f6d7', 'b3b8', 'd7b8', 'd1d8'];
    let operaOk = true;
    for (let i = 0; i < OPERA.length; i++) {
        if (i % 2 === 0) await playerMove(OPERA[i]);
        else operaOk = (await opponentMove(OPERA[i].slice(0, 2), OPERA[i].slice(2, 4))) && operaOk;
        if (i === 0) {
            check('après 1.e4 : tour incomplet « 1.|e2-e4| », aucun coup noir inventé', (await historyText()) === '1.|e2-e4|');
            check('voyant or au tour du robot', (await statusLight()) === 'rgb(200, 150, 62)', await statusLight());
        }
        if (i === 20) {
            check('11.Fxb5+ : « Échec ! Tour du robot », voyant rouge', (await statusText()) === 'Échec ! Tour du robot'
                && (await statusLight()) === 'rgb(208, 96, 92)');
            check('historique en cours : « 11.|Fc4xb5+| »', (await historyText()).endsWith('11.|Fc4xb5+|'));
        }
        if (i === 22) {
            check('12.O-O-O noté « O-O-O »', (await historyText()).endsWith('12.|O-O-O|'));
        }
    }
    check('les 33 demi-coups ont été joués (17 du joueur au clic, 16 de l\'adversaire)', operaOk
        && (await evaluate("document.querySelectorAll('#history-list .history-row').length")) === 17);
    const opera = await historyText();
    check('historique complet : numéros 1 à 17 dans l\'ordre', opera.split(' / ').every((row, i) => row.startsWith(`${i + 1}.|`)));
    check('notation : « 4.|d4xe5|Fg4xf3 », « 10.|Cc3xb5|c6xb5 », « 17.|Td1-d8#| »', opera.includes('4.|d4xe5|Fg4xf3')
        && opera.includes('10.|Cc3xb5|c6xb5') && opera.endsWith('17.|Td1-d8#|'), opera);
    check('dernière ligne mise en évidence', await evaluate(
        "document.querySelector('#history-list .history-row:last-child').classList.contains('history-row--current')"));
    const scroll = await evaluate(`(() => { const l = document.getElementById('history-list');
        return { scrollable: l.scrollHeight > l.clientHeight, atBottom: Math.abs(l.scrollHeight - l.clientHeight - l.scrollTop) < 2,
                 panel: document.querySelector('.panel--history').offsetHeight }; })()`);
    check('longue partie : la liste défile, le panneau garde 620 px, dernier coup visible',
        scroll.scrollable && scroll.atBottom && scroll.panel === 620, JSON.stringify(scroll));
    check('pièces prises par le joueur (Blancs) : 3 pions, cavalier, fou, tour noirs — SVG chargés',
        (await capturedOn('captured-by-player')) === 'bp,bp,bp,bn,bb,br', await capturedOn('captured-by-player'));
    check('pièces prises par le robot (Noirs) : pion, 2 cavaliers, fou, tour, dame blancs',
        (await capturedOn('captured-by-robot')) === 'wp,wn,wn,wb,wr,wq', await capturedOn('captured-by-robot'));
    check('avantage matériel : joueur −10, robot +10 (simple décompte des prises)',
        (await textOf('advantage-player')) === 'Avantage matériel : −10' && (await textOf('advantage-robot')) === 'Avantage matériel : +10');
    check('statut final : « Échec et mat — les Blancs gagnent », sans précision robot',
        (await statusText()) === 'Échec et mat — les Blancs gagnent' && (await statusDetail()) === '');
    check('affichage identique à l\'état Chess.js (fin de la partie de l\'Opéra)', await displayMatchesChessJs());
    check('aucun débordement horizontal avec l\'historique long', await evaluate('document.documentElement.scrollWidth <= window.innerWidth'));
    await screenshot('5a-partie-opera');

    console.log('\nStatut — échec au joueur et nulles');
    await startFromFen('4k3/8/8/8/8/5B2/3P1P2/r3K3 w - - 0 1');
    check('« Échec ! À votre tour », voyant rouge', (await statusText()) === 'Échec ! À votre tour'
        && (await statusLight()) === 'rgb(208, 96, 92)');
    await startFromFen('4k3/8/8/8/8/8/8/R3K3 w - - 99 80');
    await playerMove('a1a2');
    check('règle des 50 coups : « Partie terminée : nulle par la règle des 50 coups »',
        (await statusText()) === 'Partie terminée : nulle par la règle des 50 coups');
    await startFromFen('7k/8/5QK1/8/8/8/8/8 w - - 0 1');
    await playerMove('f6f7');
    check('pat : « Partie terminée : pat, match nul »', (await statusText()) === 'Partie terminée : pat, match nul');
    await screenshot('5b-pat');

    console.log('\nFin de partie détectée (affichage complet en phase 7)');
    await startFromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    await clickSquare('a1');
    await clickSquare('a8');
    check('mat du couloir : « Échec et mat — les Blancs gagnent »', (await statusText()) === 'Échec et mat — les Blancs gagnent');
    await clickSquare('g1');
    check('partie terminée : plus aucune sélection possible', (await squaresWith('square--selected')) === '');
    await screenshot('4e-echec-et-mat');

    console.log('\nJeu — joueur Noirs (échiquier retourné)');
    // Partie terminée par le mat ci-dessus : l'écran de résultat s'affiche (phase 7), puis « Menu principal ».
    await waitFor(async () => (await visibleScreens()) === 'end', 4000).catch(() => {});
    await click('#btn-end-menu');
    await click('#btn-new-game');
    await click(choice('playerColor', 'b'));
    await click('#btn-config-start');
    await waitForPieces();
    check('Noirs : les Blancs (robot) commencent, « Tour du robot »', (await statusText()) === 'Tour du robot');
    await clickSquare('e7');
    check('Noirs : impossible de jouer avant le robot', (await squaresWith('square--selected')) === '');
    await opponentMove('e2', 'e4');
    const e7Pos = await evaluate(`(() => { const rows = [...document.querySelectorAll('#board .board__row')];
        const i = rows.findIndex(r => r.querySelector('[data-square="e7"]'));
        return { row: i, col: [...rows[i].children].findIndex(c => c.dataset.square === 'e7') }; })()`);
    check('vue Noirs : e7 affichée 2e rangée en partant du bas, 4e colonne', e7Pos.row === 6 && e7Pos.col === 3, JSON.stringify(e7Pos));
    await clickSquare('e7');
    check('vue Noirs : clic sur e7 → coups e6, e5 sur les bonnes cases', (await squaresWith('square--selected')) === 'e7'
        && (await squaresWith('square--move')) === 'e5,e6');
    await screenshot('4f-noirs-selection');
    await clickSquare('e5');
    check('vue Noirs : coup e7 → e5 joué', (await pieceOn('e5')) === 'bp' && (await pieceOn('e7')) === null);
    check('vue Noirs : historique « 1.|e2-e4|e7-e5 », puis « Tour du robot »', (await historyText()) === '1.|e2-e4|e7-e5'
        && (await statusText()) === 'Tour du robot');
    check('affichage identique à l\'état Chess.js (vue Noirs)', await displayMatchesChessJs());
    await startFromFen('4k3/8/8/8/8/8/4p3/K7 b - - 0 1');
    await clickSquare('e2');
    await clickSquare('e1');
    const blackPromo = await evaluate(`new URL(document.querySelector('#dialog-promotion [data-promotion="q"] img').src).pathname.split('/').pop()`);
    check('promotion vue Noirs : pièces noires proposées', blackPromo === 'bQ.svg', blackPromo);
    await click('#dialog-promotion [data-promotion="r"]');
    check('promotion vue Noirs : tour noire en e1', (await pieceOn('e1')) === 'br');

    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    await click('#btn-end-menu');
    await click('#btn-new-game');

    console.log('\nRobot Stockfish (phase 6)');
    const robotInfo = () => evaluate('window.chessbotTest.robotInfo()');
    const isThinking = async () => (await robotInfo()).thinking;
    /** Attend que le robot ait fini (au joueur de jouer, ou partie terminée). */
    const waitRobotDone = (ms = 7000) => waitFor(async () => !(await isThinking())
        && !(await statusText()).includes('réfléchit'), ms).catch(() => false);
    const backToConfig = async (color, level) => {
        if ((await visibleScreens()) === 'game') {
            await click('#btn-abandon');
            await click('#btn-abandon-confirm');
        }
        if ((await visibleScreens()) === 'end') await click('#btn-end-menu');
        if ((await visibleScreens()) === 'menu') await click('#btn-new-game');
        await click(choice('playerColor', color));
        await click(choice('difficulty', level));
    };
    await evaluate('window.chessbotTest.setRobotEnabled(true)');
    const options = await evaluate('window.chessbotTest.engineOptions()');
    check('options annoncées par le moteur dans le navigateur : Skill Level 0–20',
        options?.['Skill Level']?.min === 0 && options?.['Skill Level']?.max === 20, JSON.stringify(options?.['Skill Level']));

    // --- Joueur Blancs, niveau Moyen ---
    await backToConfig('w', 'medium'); // la configuration est déjà affichée
    await click('#btn-config-start');
    await waitForPieces();
    check('Blancs : le robot attend le coup du joueur (« À votre tour »)', (await statusText()) === 'À votre tour'
        && !(await isThinking()));
    await playerMove('e2e4');
    check('après le coup du joueur : « Le robot réfléchit… », voyant or qui pulse',
        (await statusText()) === 'Le robot réfléchit…' && (await isThinking())
        && (await evaluate("document.getElementById('game-status').dataset.thinking")) === 'true');
    await screenshot('6a-robot-reflechit');
    await clickSquare('d2');
    check('pendant la réflexion : impossible de sélectionner une pièce', (await squaresWith('square--selected')) === '');
    // Délai réel d'un setTimeout(0) dans la page pendant que Stockfish calcule (awaitPromise : on attend le résultat).
    const latency = (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true,
        expression: 'new Promise((r) => { const t = performance.now(); setTimeout(() => r(performance.now() - t), 0); })' }))
        .result.result.value;
    check(`interface réactive pendant la réflexion (Worker) : setTimeout(0) servi en ${Math.round(latency)} ms (< 50 ms)`,
        latency < 50);
    await waitRobotDone();
    let info = await robotInfo();
    check('le robot a joué : coup venant de Stockfish, en moins de 5 s', info.last?.source === 'bestmove'
        && info.last.elapsedMs <= 5000, JSON.stringify(info.last));
    check('niveau Moyen appliqué : Skill Level 6, 1000 ms', info.level?.skillLevel === 6 && info.level?.movetime === 1000);
    const robotMove = `${info.last.move.from}${info.last.move.to}`;
    check('statut « À votre tour », historique « 1.|e2-e4|<coup du robot> »', (await statusText()) === 'À votre tour'
        && /^1\.\|e2-e4\|\S+$/.test(await historyText()), await historyText());
    check('dernier coup du robot mis en évidence', (await squaresWith('square--last-move'))
        === [info.last.move.from, info.last.move.to].sort().join(','), robotMove);
    check('échiquier identique à l\'état Chess.js après le coup du robot', await displayMatchesChessJs());
    await screenshot('6b-apres-coup-robot');

    // --- Joueur Noirs, niveau Facile : le robot joue le premier coup ---
    await backToConfig('b', 'easy');
    await click('#btn-config-start');
    await waitRobotDone();
    info = await robotInfo();
    board = await boardReport();
    check('Noirs : le robot (Blancs) joue automatiquement le premier coup', /^1\.\|\S+\|$/.test(await historyText())
        && info.last?.source === 'bestmove', await historyText());
    check('Noirs : échiquier retourné, « À votre tour », niveau Facile (Skill Level 0, 300 ms)',
        board.orientation === 'b' && (await statusText()) === 'À votre tour'
        && info.level?.skillLevel === 0 && info.level?.movetime === 300);
    await screenshot('6c-noirs-premier-coup-robot');
    await playerMove('e7e5');
    await waitRobotDone();
    check('Noirs : le robot répond automatiquement au coup du joueur', /^1\.\|\S+\|e7-e5 \/ 2\.\|\S+\|$/.test(await historyText()),
        await historyText());
    check('échiquier identique à l\'état Chess.js (vue Noirs)', await displayMatchesChessJs());

    // --- Trois niveaux : temps de réflexion et réglages réellement appliqués ---
    const levelTimes = {};
    for (const level of ['easy', 'medium', 'hard']) {
        await backToConfig('w', level);
        await click('#btn-config-start');
        await waitForPieces();
        await playerMove('d2d4');
        await waitRobotDone();
        info = await robotInfo();
        levelTimes[level] = { ms: info.last?.elapsedMs, skill: info.level?.skillLevel, source: info.last?.source };
    }
    check('trois niveaux : Skill Level 0 / 6 / 20 appliqués', levelTimes.easy.skill === 0 && levelTimes.medium.skill === 6
        && levelTimes.hard.skill === 20, JSON.stringify(levelTimes));
    check(`trois niveaux : temps croissant Facile ${levelTimes.easy.ms} ms < Moyen ${levelTimes.medium.ms} ms`
        + ` < Difficile ${levelTimes.hard.ms} ms`, levelTimes.easy.ms < levelTimes.medium.ms
        && levelTimes.medium.ms < levelTimes.hard.ms, JSON.stringify(levelTimes));
    check('limite de 5 s respectée à chaque niveau (Difficile compris)',
        Object.values(levelTimes).every((t) => t.ms <= 5000 && t.source === 'bestmove'), JSON.stringify(levelTimes));

    // --- Captures et avantage matériel après un coup du robot (niveau Difficile) ---
    await startFromFen('rnbqkbnr/ppp1pppp/8/3p4/4Q3/8/PPPP1PPP/RNB1KBNR b KQkq - 0 1');
    await waitRobotDone();
    check('le robot prend la dame offerte (d5xe4)', (await pieceOn('e4')) === 'bp' && /d5xe4/.test(await historyText()),
        await historyText());
    check('captures synchronisées : dame blanche dans « Capturées par le robot »',
        (await capturedOn('captured-by-robot')) === 'wq', await capturedOn('captured-by-robot'));
    check('avantage matériel synchronisé : robot +9, joueur −9', (await textOf('advantage-robot')) === 'Avantage matériel : +9'
        && (await textOf('advantage-player')) === 'Avantage matériel : −9');

    // --- Fins de partie ---
    await startFromFen('r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
    await waitRobotDone();
    check('le robot trouve le mat en un coup (Ta8-a1#) : « Échec et mat — les Noirs gagnent »',
        (await statusText()) === 'Échec et mat — les Noirs gagnent' && /Ta8-a1#/.test(await historyText()), await historyText());
    await screenshot('6d-mat-par-le-robot');
    await new Promise((r) => setTimeout(r, 1500));
    check('après le mat : le robot ne réfléchit plus et ne joue plus', !(await isThinking())
        && (await historyText()).split(' / ').length === 1);
    await startFromFen('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1');
    await new Promise((r) => setTimeout(r, 1500));
    check('robot déjà mat au début : aucune réflexion, aucun coup', !(await isThinking()) && (await historyText()) === ''
        && (await statusText()) === 'Échec et mat — les Blancs gagnent');

    // --- Abandon puis redémarrage pendant la réflexion : aucun coup tardif ---
    const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    await startFromFen(START_FEN);
    await playerMove('e2e4');
    check('niveau Difficile : réflexion en cours après 1.e4', await isThinking());
    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    const fenAfterAbandon = await evaluate('window.chessbotTest.fen()');
    await new Promise((r) => setTimeout(r, 3800));
    check('abandon pendant la réflexion : aucun coup du robot ajouté après l\'abandon',
        (await evaluate('window.chessbotTest.fen()')) === fenAfterAbandon
            && fenAfterAbandon.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b '),
        await evaluate('window.chessbotTest.fen()'));
    await click('#btn-restart');
    await playerMove('e2e4');
    await startFromFen(START_FEN); // redémarrage pendant que le robot réfléchit à 1.e4
    await new Promise((r) => setTimeout(r, 3800));
    check('redémarrage pendant la réflexion : la nouvelle partie reste intacte (pas de coup tardif)',
        (await evaluate('window.chessbotTest.fen()')) === START_FEN && (await historyText()) === '' && !(await isThinking()));

    // --- Panne du moteur : arrêt réel du Worker ---
    await evaluate('window.chessbotTest.breakEngine()');
    await playerMove('e2e4');
    await waitRobotDone();
    info = await robotInfo();
    check('moteur arrêté : le robot joue quand même un coup légal de secours, sans bloquer la partie',
        info.last?.source === 'fallback' && (await statusText()) === 'À votre tour'
        && /^1\.\|e2-e4\|\S+$/.test(await historyText()), JSON.stringify(info.last));
    check('panne signalée dans le statut (coup de secours)', (await statusDetail()).includes('coup de secours'));
    check('échiquier identique à l\'état Chess.js après le coup de secours', await displayMatchesChessJs());
    await screenshot('6e-moteur-indisponible');
    await startFromFen(START_FEN); // nouvelle partie : le moteur est recréé
    await playerMove('e2e4');
    await waitRobotDone();
    check('nouvelle partie après la panne : moteur recréé, coup de nouveau calculé par Stockfish',
        (await robotInfo()).last?.source === 'bestmove' && (await statusDetail()) === '');

    await backToConfig('w', 'hard');

    console.log('\nPause, reprise et fins de partie (phase 7) — vrai Stockfish');
    const pauseLabel = () => evaluate("document.getElementById('btn-pause').textContent");
    const overlayShown = () => evaluate("!document.getElementById('pause-overlay').hidden");
    const disabled = (id) => evaluate(`document.getElementById('${id}').disabled`);
    const resultText = () => evaluate(`['result-title', 'result-winner', 'result-reason', 'result-score', 'result-level']
        .map((id) => document.getElementById(id).textContent).join('|')`);
    const waitEnd = () => waitFor(async () => (await visibleScreens()) === 'end', 5000).catch(() => false);
    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
    const currentFen = () => evaluate('window.chessbotTest.fen()');

    // 1–6 : pause au tour du joueur, tentative de coup, reprise
    await backToConfig('w', 'medium');
    await click('#btn-config-start');
    await waitForPieces();
    await click('#btn-pause');
    check('Pause : « Partie en pause », voile affiché, bouton « Reprendre » (aria-pressed)', (await statusText()) === 'Partie en pause'
        && (await overlayShown()) && (await pauseLabel()) === 'Reprendre'
        && (await evaluate("document.getElementById('btn-pause').getAttribute('aria-pressed')")) === 'true');
    await screenshot('7a-pause');
    // Cases du bord (a2 → a3) : le centre de l'échiquier est occupé par le bouton « Reprendre » du voile.
    await clickSquare('a2');
    await clickSquare('a3');
    check('en pause : impossible de déplacer une pièce (a2 → a3 refusé), toujours en pause', (await pieceOn('a2')) === 'wp'
        && (await pieceOn('a3')) === null && (await squaresWith('square--selected')) === '' && (await historyText()) === ''
        && (await statusText()) === 'Partie en pause');
    await click('#btn-pause');
    check('Reprendre : « À votre tour », voile masqué, bouton « Pause »', (await statusText()) === 'À votre tour'
        && !(await overlayShown()) && (await pauseLabel()) === 'Pause');
    await playerMove('e2e4');
    await waitRobotDone();
    check('après la reprise, la partie continue normalement (coup du joueur puis réponse du robot)',
        /^1\.\|e2-e4\|\S+$/.test(await historyText()), await historyText());

    // 7–9 : pause pendant la réflexion de Stockfish (niveau Difficile, 3 s)
    await backToConfig('w', 'hard');
    await click('#btn-config-start');
    await waitForPieces();
    await playerMove('e2e4');
    check('niveau Difficile : Stockfish réfléchit après 1.e4', await isThinking());
    await click('#btn-pause');
    check('pause pendant la réflexion : recherche annulée, « Partie en pause »', !(await isThinking())
        && (await statusText()) === 'Partie en pause');
    const fenAtPause = await currentFen();
    await sleepMs(4000);
    check('pendant 4 s de pause : le robot ne joue pas (position et historique inchangés)',
        (await currentFen()) === fenAtPause && (await historyText()) === '1.|e2-e4|' && !(await isThinking()));
    await click('#btn-resume'); // bouton « Reprendre » du voile
    check('reprise : le robot relance sa réflexion (« Le robot réfléchit… »)', (await statusText()) === 'Le robot réfléchit…'
        && (await isThinking()));
    await waitRobotDone();
    let info7 = await robotInfo();
    check('reprise : le robot répond par un seul coup Stockfish (pas de double coup)',
        /^1\.\|e2-e4\|\S+$/.test(await historyText()) && info7.last?.source === 'bestmove'
        && (await currentFen()).split(' ')[1] === 'w', await historyText());
    check('échiquier identique à l\'état Chess.js après pause et reprise', await displayMatchesChessJs());

    // 10 : abandon puis annulation
    await click('#btn-abandon');
    await click('#btn-abandon-cancel');
    check('abandon annulé : la partie continue (écran Partie, « À votre tour »)', (await visibleScreens()) === 'game'
        && (await statusText()) === 'À votre tour');

    // 11–12 : abandon confirmé pendant que Stockfish réfléchit
    await playerMove('d2d4');
    check('Stockfish réfléchit avant l\'abandon', await isThinking());
    await click('#btn-abandon');
    await click('#btn-abandon-confirm');
    const fenAtResign = await currentFen();
    check('abandon confirmé : écran de résultat « DÉFAITE | Le robot a gagné | Abandon du joueur | 0 – 1 »',
        (await visibleScreens()) === 'end'
        && (await resultText()) === 'DÉFAITE|Le robot a gagné|Abandon du joueur|0 – 1|Difficile · vous jouiez les Blancs',
        await resultText());
    await screenshot('7b-resultat-abandon');
    await sleepMs(3500);
    check('après l\'abandon : aucun coup tardif du robot', (await currentFen()) === fenAtResign);

    // 16 : recommencer avec les mêmes paramètres
    await click('#btn-restart');
    await waitForPieces();
    check('Recommencer : nouvelle partie propre (position initiale, historique, captures, statut, pause)',
        (await currentFen()) === START_FEN && (await historyText()) === '' && (await capturedOn('captured-by-player')) === ''
        && (await capturedOn('captured-by-robot')) === '' && (await textOf('advantage-player')) === 'Avantage matériel : égalité'
        && (await statusText()) === 'À votre tour' && (await pauseLabel()) === 'Pause' && !(await overlayShown())
        && !(await disabled('btn-pause')) && !(await disabled('btn-abandon')) && (await squaresWith('square--last-move')) === '');
    check('Recommencer : mêmes paramètres (« Vous : Blancs · Niveau : Difficile »)',
        (await evaluate("document.getElementById('game-info').textContent")) === 'Vous : Blancs · Niveau : Difficile');

    // 13 : mat donné par le robot
    await startFromFen('r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
    await waitRobotDone();
    check('partie terminée : boutons Pause et Abandonner désactivés', (await disabled('btn-pause')) && (await disabled('btn-abandon')));
    check('l\'échiquier final reste visible avant l\'écran de résultat', (await visibleScreens()) === 'game');
    await waitEnd();
    check('mat du robot : « DÉFAITE | Le robot a gagné | Échec et mat | 0 – 1 »',
        (await resultText()) === 'DÉFAITE|Le robot a gagné|Échec et mat|0 – 1|Difficile · vous jouiez les Blancs', await resultText());
    await screenshot('7c-defaite-mat');

    // 14 : mat donné par le joueur
    await startFromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    await playerMove('d1d8');
    await waitEnd();
    check('mat du joueur : « VICTOIRE | Vous avez battu le robot | Échec et mat | 1 – 0 »',
        (await resultText()) === 'VICTOIRE|Vous avez battu le robot|Échec et mat|1 – 0|Difficile · vous jouiez les Blancs',
        await resultText());
    check('après le mat du joueur : aucune recherche du robot', !(await isThinking()));
    await screenshot('7d-victoire');

    // 15 : matchs nuls
    await startFromFen('7k/8/5QK1/8/8/8/8/8 w - - 0 1');
    await playerMove('f6f7');
    await waitEnd();
    check('pat : « MATCH NUL | Aucun gagnant | Pat | ½ – ½ »',
        (await resultText()) === 'MATCH NUL|Aucun gagnant|Pat|½ – ½|Difficile · vous jouiez les Blancs', await resultText());
    await screenshot('7e-match-nul');
    await startFromFen('4k3/8/8/8/8/8/8/R3K3 w - - 99 80');
    await playerMove('a1a2');
    await waitEnd();
    check('règle des 50 coups : « MATCH NUL », raison « Règle des 50 coups »', (await resultText()).startsWith('MATCH NUL|Aucun gagnant|Règle des 50 coups|½ – ½'));

    // 17 : retour au menu principal
    await click('#btn-end-menu');
    check('« Menu principal » depuis l\'écran de résultat', (await visibleScreens()) === 'menu');

    // Pause sur écran réduit (capture)
    await setViewport(1024, 768);
    await backToConfig('w', 'medium');
    await click('#btn-config-start');
    await waitForPieces();
    await click('#btn-pause');
    check('1024 × 768 : voile de pause aligné sur l\'échiquier', await evaluate(`(() => {
        const o = document.getElementById('pause-overlay').getBoundingClientRect();
        const b = document.getElementById('board').getBoundingClientRect();
        return Math.abs(o.width - b.width) < 1 && Math.abs(o.top - b.top) < 1; })()`));
    await screenshot('7f-pause-1024');
    await click('#btn-pause');
    await setViewport(1280, 800);
    await backToConfig('w', 'hard');

    console.log('\nAffichage réduit (1024 × 768)');
    await setViewport(1024, 768);
    const noHorizontalScroll = () => evaluate('document.documentElement.scrollWidth <= window.innerWidth');
    check('configuration : pas de défilement horizontal', await noHorizontalScroll());
    await click('#btn-config-start');
    check('partie : pas de défilement horizontal', await noHorizontalScroll());
    board = await boardReport();
    check('1024 × 768 : échiquier réduit à la hauteur de la fenêtre et toujours carré',
        board.boardRect.w === board.boardRect.h && board.boardRect.w <= 768 - 190 + 1, JSON.stringify(board.boardRect));
    await screenshot('3b-partie-1024');
    await setViewport(1366, 650);
    board = await boardReport();
    check('portable 1366 × 768 (≈ 650 px visibles) : échiquier entièrement visible',
        await evaluate("document.getElementById('board').getBoundingClientRect().bottom <= window.innerHeight"),
        JSON.stringify(board.boardRect));
    await screenshot('3e-partie-1366x650');
    await setViewport(1280, 800);

    console.log('\nQualité');
    check('aucune exception JavaScript', events.exceptions.length === 0, events.exceptions.join(' / '));
    const errors = events.console.filter((c) => c.type === 'error');
    check('aucune erreur dans la console', errors.length === 0, errors.map((e) => e.text).join(' / '));
    check('moteur chargé : « Stockfish 19 Lite WASM prêt dans un Web Worker » (console)',
        events.console.some((c) => c.text.includes('Stockfish 19 Lite WASM prêt dans un Web Worker')));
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
    // --host-resolver-rules : tout nom de domaine autre que localhost est introuvable → la page fonctionne
    // comme sur une machine sans Internet (fonctionnement hors ligne vérifié pendant tout le scénario).
    const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost',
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
