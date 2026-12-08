/**
 * Phase 8 — fonctionnement hors ligne (critère essentiel du cahier des charges, §11.2).
 *
 *   node tests/browser/offline.mjs [dossier-captures]
 *
 * Étape 1 — navigateur normal : on charge ChessBot et on relève TOUTES les requêtes :
 *           elles doivent toutes viser le serveur local, et chaque ressource nécessaire doit être chargée.
 * Étape 2 — navigateur SANS accès Internet : tout le trafic hors localhost passe par un proxy inexistant
 *           et la résolution de noms hors localhost est impossible. On prouve d'abord que le blocage est
 *           effectif (un vrai site externe doit échouer), puis on recharge l'application, on commence une
 *           partie et on joue plusieurs coups contre le vrai Stockfish (Web Worker).
 *
 * Limite : la connexion du système d'exploitation n'est pas coupée (voir docs/rapport-phase-8.md).
 */
import {
    boardMatchesChessJs, createChecklist, launch, newGame, robotInfo, sleep, statusText, waitFor, waitRobot,
} from './harness.mjs';

const SCREENSHOT_DIR = process.argv[2] ?? null;
const { check, summary } = createChecklist();
const REQUIRED = [
    '/index.html', '/css/tokens.css', '/css/main.css', '/css/game.css', '/css/board.css', '/js/main.js',
    '/vendor/chess.js/chess.js', '/vendor/stockfish/stockfish-19-lite-single.js',
    '/vendor/stockfish/stockfish-19-lite-single.wasm', '/fonts/inter-latin-wght-normal.woff2',
    '/assets/pieces/cburnett/wK.svg', '/assets/pieces/cburnett/bK.svg',
];
const PLAYER_MOVES = 6;

/** Joue un coup légal du joueur au clic (choisi avec Chess.js chargé dans la page, depuis le serveur local). */
async function playAnyLegalMove(page, index) {
    const move = await page.evaluate(`(async () => {
        const { Chess } = await import('/vendor/chess.js/chess.js');
        const moves = new Chess(window.chessbotTest.fen()).moves({ verbose: true });
        const m = moves[(${index} * 7) % moves.length];
        return { from: m.from, to: m.to, promotion: m.promotion ?? null };
    })()`, true);
    await page.click(`#board [data-square="${move.from}"]`);
    await page.click(`#board [data-square="${move.to}"]`);
    if (move.promotion) await page.click('#dialog-promotion [data-promotion="q"]');
    return move;
}

async function step1() {
    console.log('\nÉtape 1 — navigateur normal : origine de toutes les requêtes');
    const page = await launch({ port: 8083, debugPort: 9336 });
    try {
        await page.viewport(1280, 800);
        await page.open('?test');
        await waitFor(() => page.events.console.some((c) => c.text.includes('prêt dans un Web Worker')), 15000);
        await newGame(page, 'w', 'medium'); // charge les pièces SVG
        const local = page.events.requests.filter((u) => u.startsWith(page.baseUrl) || u.startsWith('data:'));
        const external = page.events.requests.filter((u) => !local.includes(u));
        check(`${page.events.requests.length} requêtes, toutes vers le serveur local`, external.length === 0, external.join(', '));
        const paths = new Set(local.map((u) => (u.startsWith('data:') ? 'data:' : new URL(u).pathname)));
        paths.add('/index.html'); // la page elle-même est demandée sous « / »
        const missing = REQUIRED.filter((p) => !paths.has(p));
        check('ressources indispensables chargées localement (CSS, JS, Chess.js, Stockfish JS + WASM, police, pièces)',
            missing.length === 0, `manquantes : ${missing.join(', ')}`);
        check('le fichier WASM du moteur est chargé par le Web Worker depuis le serveur local',
            page.events.workerRequests.some((u) => u === `${page.baseUrl}vendor/stockfish/stockfish-19-lite-single.wasm`),
            page.events.workerRequests.join(', '));
    } finally {
        await page.close();
    }
}

async function step2() {
    console.log('\nÉtape 2 — navigateur sans accès Internet');
    const page = await launch({
        port: 8084,
        debugPort: 9337,
        screenshotDir: SCREENSHOT_DIR,
        browserArgs: [
            '--proxy-server=http://127.0.0.1:9',            // proxy inexistant : aucune sortie possible
            '--proxy-bypass-list=localhost;127.0.0.1',      // seul le serveur local reste joignable
            '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost',
        ],
    });
    try {
        await page.viewport(1280, 800);
        await page.open('?test');
        const probe = await page.evaluate(`(async () => {
            const results = [];
            for (const url of ['https://www.google.com/favicon.ico', 'https://cdn.jsdelivr.net/npm/chess.js', 'http://example.com/']) {
                try { await fetch(url, { mode: 'no-cors', cache: 'no-store' }); results.push(url + ' : JOIGNABLE'); }
                catch (e) { results.push(url + ' : bloqué'); }
            }
            return results;
        })()`, true);
        check('Internet réellement inaccessible depuis la page (3 sites externes testés)',
            probe.every((r) => r.endsWith('bloqué')), probe.join(' | '));

        await page.send('Page.reload', { ignoreCache: true });
        await waitFor(async () => (await page.evaluate('document.readyState')) === 'complete'
            && (await page.screen()) === 'menu');
        check('rechargement de l\'application sans Internet : menu affiché', (await page.screen()) === 'menu');
        await waitFor(() => page.evaluate('!!window.chessbotTest'), 5000);
        const fontOk = await page.evaluate("document.fonts.ready.then(() => document.fonts.check('700 24px Inter'))", true);
        check('police Inter locale chargée', fontOk);
        await page.screenshot('hors-ligne-1-menu');

        await newGame(page, 'w', 'medium');
        check('partie commencée, 32 pièces SVG chargées', await page.evaluate(
            "document.querySelectorAll('#board .piece').length === 32 && [...document.querySelectorAll('#board .piece')].every(p => p.naturalWidth > 0)"));
        let allBestmove = true;
        let maxMs = 0;
        for (let i = 0; i < PLAYER_MOVES; i++) {
            const status = await page.evaluate("document.getElementById('game-status').dataset.state");
            if (status !== 'player') break; // partie terminée entre-temps
            await playAnyLegalMove(page, i);
            await waitRobot(page);
            const info = await robotInfo(page);
            allBestmove = allBestmove && info.last?.source === 'bestmove';
            maxMs = Math.max(maxMs, info.last?.elapsedMs ?? 99999);
        }
        const plies = await page.evaluate("window.chessbotTest.fen() && document.querySelectorAll('#history-list .history-row').length");
        check(`${PLAYER_MOVES} coups du joueur et ${PLAYER_MOVES} réponses de Stockfish sans Internet (${plies} tours dans l'historique)`,
            plies >= PLAYER_MOVES && allBestmove, `source Stockfish pour tous : ${allBestmove}`);
        check(`chaque réponse du robot en moins de 5 s (max ${maxMs} ms)`, maxMs <= 5000);
        check('échiquier identique à l\'état Chess.js', await boardMatchesChessJs(page));
        check('statut final cohérent', ['À votre tour', 'Échec ! À votre tour'].includes(await statusText(page))
            || (await page.screen()) === 'end');
        const pieceImages = await page.evaluate("[...document.querySelectorAll('img')].filter(i => i.src).every(i => i.naturalWidth > 0)");
        check('toutes les images de la page affichées (pièces de l\'échiquier et des captures)', pieceImages);
        await page.screenshot('hors-ligne-2-partie');

        const external = page.events.requests.filter((u) => !u.startsWith(page.baseUrl) && !u.startsWith('data:'));
        const appExternal = external.filter((u) => !probe.some((p) => p.startsWith(u.replace(/\/$/, ''))) && !u.includes('google.com')
            && !u.includes('jsdelivr') && !u.includes('example.com'));
        check('aucune requête externe émise par l\'application (hors sondes de blocage)', appExternal.length === 0, appExternal.join(', '));
        check('aucune exception JavaScript', page.events.exceptions.length === 0, page.events.exceptions.join(' / '));
    } finally {
        await page.close();
    }
}

async function main() {
    try {
        await step1();
        await step2();
    } catch (error) {
        check('le scénario s\'exécute jusqu\'au bout', false, error.stack);
    }
    await sleep(100);
    process.exit(summary() ? 1 : 0);
}

main();
