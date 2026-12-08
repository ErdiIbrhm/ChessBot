/**
 * Phase 8 — adaptation de l'interface : 7 dimensions d'écran, mesurées dans la vraie page.
 *
 *   node tests/browser/responsive.mjs [dossier-captures]
 *
 * Pour chaque dimension : menu, configuration, partie (avec historique et captures réels,
 * coups joués au clic), confirmation d'abandon et écran de résultat. Mesures : échiquier
 * entièrement visible sans défilement, taille des cases et des coordonnées, débordement
 * horizontal, chevauchements (boutons, panneaux / échiquier), accès aux commandes.
 * Le robot est désactivé ici (adversaire joué par l'accès de test) : seule la mise en page est testée.
 */
import { createChecklist, historyText, launch, newGame, playerMove, sleep } from './harness.mjs';

const SIZES = [
    { name: '1920x1080', width: 1920, height: 1080 },
    { name: '1440x900', width: 1440, height: 900 },
    { name: '1366x768', width: 1366, height: 768 },
    { name: '1280x720', width: 1280, height: 720 },
    { name: '1024x768', width: 1024, height: 768 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '390x844', width: 390, height: 844, mobile: true },
];

/** Début de la partie de l'Opéra : 4 captures, historique sur 6 tours. */
const MOVES = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'c8g4', 'd4e5', 'g4f3', 'd1f3', 'd6e5', 'f1c4', 'g8f6'];

const SCREENSHOT_DIR = process.argv[2] ?? null;
const { check, summary } = createChecklist();

/** Mesures de mise en page de l'écran Partie (dans le repère de la fenêtre, défilement à 0). */
const MEASURE_GAME = `(() => {
    window.scrollTo(0, 0);
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect();
        return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
    const overlap = (a, b) => a && b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const board = r('#board');
    const square = document.querySelector('#board .square').getBoundingClientRect().width;
    const coord = parseFloat(getComputedStyle(document.querySelector('#board .coord')).fontSize);
    const piece = document.querySelector('#board .piece').getBoundingClientRect().width;
    const title = r('#game-title'), pill = r('#game-info'), pause = r('#btn-pause'), abandon = r('#btn-abandon');
    const side = r('.game-layout__side'), history = r('.panel--history'), status = r('#game-status');
    return {
        vw: window.innerWidth, vh: window.innerHeight,
        hOverflow: document.documentElement.scrollWidth > window.innerWidth,
        board, square, coord, piece,
        boardVisible: board.left >= 0 && board.top >= 0 && board.right <= window.innerWidth && board.bottom <= window.innerHeight,
        buttonsOverlap: overlap(pause, abandon) || overlap(pause, pill) || overlap(abandon, pill) || overlap(pause, title),
        buttonsInView: [pause, abandon].every((b) => b.left >= 0 && b.right <= window.innerWidth && b.top >= 0),
        panelsOverBoard: overlap(board, side) || overlap(board, history) || overlap(board, status),
        statusVisible: status.bottom <= window.innerHeight,
    };
})()`;

async function main() {
    const page = await launch({ port: 8082, debugPort: 9335, screenshotDir: SCREENSHOT_DIR });
    console.log(`Navigateur : ${page.browserPath}`);
    try {
        await page.viewport(1280, 800);
        await page.open('?test');
        await page.evaluate('window.chessbotTest.setRobotEnabled(false)');

        for (const size of SIZES) {
            console.log(`\n${size.name}${size.mobile ? ' (émulation mobile)' : ''}`);
            await page.viewport(size.width, size.height, size.mobile);

            // Menu
            await page.open('?test');
            await page.evaluate('window.chessbotTest.setRobotEnabled(false)');
            const menu = await page.evaluate(`(() => { const b = [...document.querySelectorAll('#btn-new-game, #btn-quit')]
                .map(e => e.getBoundingClientRect());
                return { hOverflow: document.documentElement.scrollWidth > innerWidth,
                         inView: b.every(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) }; })()`);
            check(`menu : boutons visibles, aucun débordement horizontal`, menu.inView && !menu.hOverflow, JSON.stringify(menu));
            await page.screenshot(`${size.name}-1-menu`);

            // Configuration
            await page.click('#btn-new-game');
            const config = await page.evaluate(`(() => { const c = document.getElementById('config-form').getBoundingClientRect();
                return { hOverflow: document.documentElement.scrollWidth > innerWidth, cardFits: c.left >= 0 && c.right <= innerWidth }; })()`);
            check('configuration : carte dans la largeur, aucun débordement horizontal', config.cardFits && !config.hOverflow,
                JSON.stringify(config));
            await page.screenshot(`${size.name}-2-configuration`);

            // Partie avec historique et captures (Blancs au clic, Noirs par l'accès de test)
            await newGame(page, 'w', 'medium');
            for (let i = 0; i < MOVES.length; i++) {
                const lan = MOVES[i];
                if (i % 2 === 0) await playerMove(page, lan);
                else await page.evaluate(`window.chessbotTest.playOpponentMove({ from: '${lan.slice(0, 2)}', to: '${lan.slice(2, 4)}' })`);
            }
            await sleep(200);
            const m = await page.evaluate(MEASURE_GAME);
            check(`partie jouée : 6 tours dans l'historique`, (await historyText(page)).split(' / ').length === 6);
            check(`échiquier entièrement visible sans défilement (${Math.round(m.board.width)} px, cases ${Math.round(m.square)} px)`,
                m.boardVisible, JSON.stringify(m.board));
            check(`pièces et coordonnées lisibles (pièces ${Math.round(m.piece)} px ≥ 28, coordonnées ${m.coord} px ≥ 10)`,
                m.piece >= 28 && m.coord >= 10);
            check('aucun débordement horizontal', !m.hOverflow);
            check('boutons Pause / Abandonner : visibles et sans chevauchement', m.buttonsInView && !m.buttonsOverlap);
            check('panneaux (captures, historique, statut) sans chevauchement de l\'échiquier', !m.panelsOverBoard);
            check('barre de statut visible sans défilement', m.statusVisible, `bas du statut à ${Math.round(m.status?.bottom ?? 0)} px`);
            const reach = await page.evaluate(`(() => {
                const ok = (sel) => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'nearest' });
                    const b = e.getBoundingClientRect(); return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight + 1; };
                const res = { captures: ok('#captured-by-player'), history: ok('#history-list'),
                    capturedCount: document.querySelectorAll('.captured-piece').length };
                window.scrollTo(0, 0); return res; })()`);
            check(`historique et captures accessibles (${reach.capturedCount} pièces capturées affichées)`,
                reach.captures && reach.history && reach.capturedCount === 4, JSON.stringify(reach));
            await page.screenshot(`${size.name}-3-partie`);

            // Confirmation d'abandon
            await page.click('#btn-abandon');
            const dialog = await page.evaluate(`(() => { const d = document.getElementById('dialog-abandon').getBoundingClientRect();
                return d.left >= 0 && d.right <= innerWidth && d.top >= 0 && d.bottom <= innerHeight; })()`);
            check('confirmation d\'abandon entièrement visible', dialog);
            await page.screenshot(`${size.name}-4-abandon`);

            // Écran de résultat
            await page.click('#btn-abandon-confirm');
            const result = await page.evaluate(`(() => { const c = document.getElementById('result-card').getBoundingClientRect();
                const btns = [...document.querySelectorAll('#btn-restart, #btn-end-menu')].map(e => e.getBoundingClientRect());
                return { fits: c.left >= 0 && c.right <= innerWidth, hOverflow: document.documentElement.scrollWidth > innerWidth,
                         buttons: btns.every(b => b.width > 0 && b.left >= 0 && b.right <= innerWidth) }; })()`);
            check('écran de résultat : carte et boutons dans la largeur', result.fits && result.buttons && !result.hOverflow,
                JSON.stringify(result));
            await page.screenshot(`${size.name}-5-resultat`);
        }

        check('aucune exception JavaScript', page.events.exceptions.length === 0, page.events.exceptions.join(' / '));
        const errors = page.events.console.filter((c) => c.type === 'error');
        check('aucune erreur dans la console', errors.length === 0, errors.map((e) => e.text).join(' / '));
    } catch (error) {
        check('le scénario s\'exécute jusqu\'au bout', false, error.stack);
    } finally {
        await page.close();
    }
    process.exit(summary() ? 1 : 0);
}

main();
