/**
 * Phase 8 — campagne complémentaire dans le navigateur (vrais clics), pour les cas que
 * tests/browser/navigation.mjs ne couvre pas entièrement :
 *   - les 4 promotions (dame, tour, fou, cavalier) choisies dans la boîte de dialogue ;
 *   - répétition de position et matériel insuffisant jusqu'à l'écran de résultat ;
 *   - parties entières contre le VRAI Stockfish aux 3 niveaux : chaque coup du robot doit être
 *     légal (accepté par Chess.js, historique +1), venir de Stockfish et prendre moins de 5 s.
 *
 *   node tests/browser/campaign.mjs
 */
import {
    boardMatchesChessJs, createChecklist, launch, newGame, playerMove, resultText, robotInfo, sleep, waitFor, waitRobot,
} from './harness.mjs';

const { check, summary } = createChecklist();

const pieceOn = (page, sq) => page.evaluate(`document.querySelector('#board [data-square="${sq}"] .piece')?.dataset.piece ?? null`);
const startFromFen = async (page, f) => {
    await page.evaluate(`window.chessbotTest.startFromFen(${JSON.stringify(f)})`);
    await sleep(200);
};
const waitEnd = (page) => waitFor(async () => (await page.screen()) === 'end', 5000).catch(() => false);

/** Coup légal du joueur, choisi par Chess.js dans la page (indice variable pour varier les parties). */
async function playLegal(page, index) {
    const move = await page.evaluate(`(async () => {
        const { Chess } = await import('/vendor/chess.js/chess.js');
        const moves = new Chess(window.chessbotTest.fen()).moves({ verbose: true });
        const m = moves[(${index} * 5 + 3) % moves.length];
        return { from: m.from, to: m.to, promotion: m.promotion ?? null };
    })()`, true);
    await page.click(`#board [data-square="${move.from}"]`);
    await page.click(`#board [data-square="${move.to}"]`);
    if (move.promotion) await page.click('#dialog-promotion [data-promotion="q"]');
}

/** Nombre de demi-coups joués (lu dans l'historique de Chess.js via la FEN : compteur de coups). */
async function halfMoves(page) {
    return page.evaluate(`(() => { const parts = window.chessbotTest.fen().split(' ');
        return (Number(parts[5]) - 1) * 2 + (parts[1] === 'b' ? 1 : 0); })()`);
}

async function main() {
    const page = await launch({ port: 8085, debugPort: 9338 });
    console.log(`Navigateur : ${page.browserPath}`);
    try {
        await page.viewport(1280, 800);
        await page.open('?test');
        await waitFor(() => page.events.console.some((c) => c.text.includes('prêt dans un Web Worker')), 15000);

        console.log('\nPromotions choisies dans la boîte de dialogue (robot désactivé)');
        await page.evaluate('window.chessbotTest.setRobotEnabled(false)');
        await newGame(page, 'w', 'medium');
        const names = { q: 'dame', r: 'tour', b: 'fou', n: 'cavalier' };
        const shown = { q: 'dame blanche', r: 'tour blanche', b: 'fou blanc', n: 'cavalier blanc' };
        for (const piece of ['q', 'r', 'b', 'n']) {
            await startFromFen(page, '8/4P3/8/8/8/8/k6p/4K3 w - - 0 1');
            await playerMove(page, 'e7e8');
            const open = await page.evaluate("document.getElementById('dialog-promotion').open");
            await page.click(`#dialog-promotion [data-promotion="${piece}"]`);
            check(`promotion en ${names[piece]} : boîte ouverte, ${shown[piece]} en e8`,
                open && (await pieceOn(page, 'e8')) === `w${piece}` && (await pieceOn(page, 'e7')) === null);
        }

        console.log('\nNulles jusqu\'à l\'écran de résultat (robot désactivé)');
        await startFromFen(page, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
        for (let i = 0; i < 2; i++) {
            await playerMove(page, 'g1f3');
            await page.evaluate("window.chessbotTest.playOpponentMove({ from: 'g8', to: 'f6' })");
            await playerMove(page, 'f3g1');
            await page.evaluate("window.chessbotTest.playOpponentMove({ from: 'f6', to: 'g8' })");
        }
        await waitEnd(page);
        check('répétition de position (Cg1-f3 / Cg8-f6 ×2) : « MATCH NUL | Aucun gagnant | Répétition de position | ½ – ½ »',
            (await resultText(page)) === 'MATCH NUL|Aucun gagnant|Répétition de position|½ – ½', await resultText(page));
        await startFromFen(page, '8/8/8/8/8/2r5/1K6/7k w - - 0 1');
        await playerMove(page, 'b2c3');
        await waitEnd(page);
        check('matériel insuffisant (le roi prend la dernière tour) : « MATCH NUL … Matériel insuffisant »',
            (await resultText(page)) === 'MATCH NUL|Aucun gagnant|Matériel insuffisant|½ – ½', await resultText(page));

        console.log('\nParties contre le vrai Stockfish : légalité et temps de chaque coup du robot');
        await page.evaluate('window.chessbotTest.setRobotEnabled(true)');
        for (const [level, moves] of [['easy', 12], ['medium', 8], ['hard', 5]]) {
            await newGame(page, 'w', level);
            let robotMoves = 0;
            let legal = true;
            let fromStockfish = true;
            let maxMs = 0;
            let consistent = true;
            for (let i = 0; i < moves; i++) {
                if ((await page.evaluate("document.getElementById('game-status').dataset.state")) !== 'player') break;
                const before = await halfMoves(page);
                await playLegal(page, i);
                await waitRobot(page);
                if ((await page.screen()) !== 'game') break; // partie terminée
                const after = await halfMoves(page);
                const info = await robotInfo(page);
                if (after === before + 2) robotMoves += 1;
                else if (after !== before + 1) legal = false; // +1 seulement si la partie s'est terminée sur le coup du joueur
                fromStockfish = fromStockfish && info.last?.source === 'bestmove';
                maxMs = Math.max(maxMs, info.last?.elapsedMs ?? 0);
                consistent = consistent && (await boardMatchesChessJs(page));
            }
            check(`${level} : ${robotMoves} coups du robot, tous légaux et appliqués par Chess.js`, legal && robotMoves > 0);
            check(`${level} : tous calculés par Stockfish, max ${maxMs} ms (< 5 s)`, fromStockfish && maxMs <= 5000);
            check(`${level} : échiquier toujours identique à l'état Chess.js`, consistent);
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
