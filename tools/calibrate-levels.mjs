/**
 * Calibration des trois niveaux du robot avec le VRAI moteur embarqué et les réglages
 * exacts de l'application (js/config.js → DIFFICULTIES).
 *
 *   node tools/calibrate-levels.mjs [fichier-résultat.md]      calibration complète (≈ 15 min)
 *   node tools/calibrate-levels.mjs --times                    B seulement (1 essai par position et par niveau)
 *   node tools/calibrate-levels.mjs --game=hard-medium:black   une seule partie de C (couleur du plus fort)
 *
 * Les options partielles servent à compléter une calibration interrompue sans tout relancer.
 *
 * Mesures :
 *   A. Positions tactiques (mat en un coup, pièce gratuite à prendre), plusieurs essais par niveau :
 *      combien de fois le niveau trouve-t-il le bon coup ?
 *   B. Temps de réponse par niveau (doit rester sous 5 s).
 *   C. Mini-matchs entre niveaux voisins (Moyen–Facile, Difficile–Moyen), couleurs alternées.
 *
 * Durée : environ 15 minutes (les parties de niveau Difficile utilisent 3 s par coup).
 */
import { writeFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js/chess.js';
import { EngineClient } from '../js/ai/engine.js';
import { DIFFICULTIES, ENGINE_GIVE_UP_AFTER_MS, ENGINE_STOP_AFTER_MS } from '../js/config.js';
import { startRealEngine } from './node-engine.js';

const TRIES = 5;
const GAMES_PER_PAIR = 2;
const MAX_PLIES = 120;
const LIMITS = { stopAfterMs: ENGINE_STOP_AFTER_MS, giveUpAfterMs: ENGINE_GIVE_UP_AFTER_MS };

/** Positions tactiques : réussite = mat, ou prise de la pièce indiquée. */
const PUZZLES = [
    { name: 'Mat du couloir (Blancs)', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', goal: 'mate' },
    { name: 'Mat du couloir (Noirs)', fen: 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', goal: 'mate' },
    { name: 'Mat avec la dame', fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1', goal: 'mate' },
    { name: 'Mat du berger', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', goal: 'mate' },
    { name: 'Dame gratuite (tour)', fen: 'k7/8/8/3q4/8/8/8/K2R4 w - - 0 1', goal: 'q' },
    { name: 'Dame gratuite (Noirs)', fen: 'k2r4/8/8/8/3Q4/8/8/K7 b - - 0 1', goal: 'q' },
    { name: 'Cavalier gratuit (fou)', fen: 'k7/8/8/8/8/2n5/8/K3B3 w - - 0 1', goal: 'n' },
    { name: 'Tour gratuite (roi)', fen: 'k7/8/8/8/8/8/1r6/K7 w - - 0 1', goal: 'r' },
];

function succeeded(puzzle, uci) {
    const chess = new Chess(puzzle.fen);
    try {
        const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        return puzzle.goal === 'mate' ? chess.isCheckmate() : move.captured === puzzle.goal;
    } catch {
        return false;
    }
}

async function createEngine() {
    const engine = new EngineClient({ createWorker: startRealEngine });
    await engine.init();
    return engine;
}

async function bestMove(engine, level, fen) {
    engine.setOption('Skill Level', level.skillLevel);
    return engine.search({ fen, movetime: level.movetime, ...LIMITS });
}

/* ---------- A + B : positions tactiques et temps ---------- */

async function runPuzzles(engine) {
    const rows = [];
    const times = {};
    for (const [key, level] of Object.entries(DIFFICULTIES)) {
        times[key] = [];
        const row = { level: level.label, scores: [] };
        for (const puzzle of PUZZLES) {
            let ok = 0;
            for (let i = 0; i < TRIES; i++) {
                await engine.newGame();
                const result = await bestMove(engine, level, puzzle.fen);
                times[key].push(result.elapsedMs);
                if (result.move && succeeded(puzzle, result.move)) ok += 1;
            }
            row.scores.push(ok);
        }
        rows.push(row);
        console.log(`${level.label} : ${row.scores.join(' ')} (sur ${TRIES})`);
    }
    return { rows, times };
}

/* ---------- C : mini-matchs ---------- */

async function playGame(engines, levels) {
    const chess = new Chess();
    await Promise.all(engines.map((e) => e.newGame()));
    while (!chess.isGameOver() && chess.history().length < MAX_PLIES) {
        const side = chess.turn() === 'w' ? 0 : 1;
        const { move } = await bestMove(engines[side], levels[side], chess.fen());
        chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
    }
    const plies = chess.history().length;
    if (chess.isCheckmate()) return { winner: chess.turn() === 'w' ? 'black' : 'white', plies, reason: 'mat' };
    const reason = chess.isGameOver() ? 'nulle' : `limite de ${MAX_PLIES} demi-coups`;
    return { winner: 'draw', plies, reason };
}

async function runMatches(engineA, engineB) {
    const pairs = [['medium', 'easy'], ['hard', 'medium']];
    const results = [];
    for (const [strong, weak] of pairs) {
        const score = { strongWins: 0, weakWins: 0, draws: 0 };
        for (let g = 0; g < GAMES_PER_PAIR; g++) {
            const strongIsWhite = g % 2 === 0;
            const levels = strongIsWhite ? [DIFFICULTIES[strong], DIFFICULTIES[weak]] : [DIFFICULTIES[weak], DIFFICULTIES[strong]];
            const { winner, plies, reason } = await playGame([engineA, engineB], levels);
            if (winner === 'draw') score.draws += 1;
            else if ((winner === 'white') === strongIsWhite) score.strongWins += 1;
            else score.weakWins += 1;
            console.log(`${DIFFICULTIES[strong].label} (${strongIsWhite ? 'Blancs' : 'Noirs'}) – ${DIFFICULTIES[weak].label} : `
                + `${winner} (${reason}, ${plies} demi-coups)`);
        }
        results.push({ strongLabel: DIFFICULTIES[strong].label, weakLabel: DIFFICULTIES[weak].label, ...score });
    }
    return results;
}

/* ---------- Rapport ---------- */

function stats(list) {
    const sortedList = [...list].sort((a, b) => a - b);
    const avg = Math.round(list.reduce((s, x) => s + x, 0) / list.length);
    return { min: sortedList[0], avg, max: sortedList.at(-1) };
}

/* ---------- Modes partiels ---------- */

async function runTimesOnly() {
    const engine = await createEngine();
    console.log(`Moteur : ${engine.name} — B. temps de réponse (1 essai par position et par niveau)`);
    for (const [key, level] of Object.entries(DIFFICULTIES)) {
        const times = [];
        for (const puzzle of PUZZLES) {
            await engine.newGame();
            times.push((await bestMove(engine, level, puzzle.fen)).elapsedMs);
        }
        const s = stats(times);
        console.log(`| ${DIFFICULTIES[key].label} | ${s.min} | ${s.avg} | ${s.max} |  (${times.length} mesures)`);
    }
    engine.terminate();
}

async function runSingleGame(spec) {
    const [, strong, weak, color] = /^(\w+)-(\w+):(white|black)$/.exec(spec) ?? [];
    if (!DIFFICULTIES[strong] || !DIFFICULTIES[weak]) throw new Error(`--game invalide : ${spec}`);
    const engines = [await createEngine(), await createEngine()];
    const strongIsWhite = color === 'white';
    const levels = strongIsWhite ? [DIFFICULTIES[strong], DIFFICULTIES[weak]] : [DIFFICULTIES[weak], DIFFICULTIES[strong]];
    const { winner, plies, reason } = await playGame(engines, levels);
    console.log(`${DIFFICULTIES[strong].label} (${strongIsWhite ? 'Blancs' : 'Noirs'}) – ${DIFFICULTIES[weak].label} : `
        + `${winner} (${reason}, ${plies} demi-coups)`);
    engines.forEach((e) => e.terminate());
}

async function main() {
    const timesFlag = process.argv.includes('--times');
    const gameArg = process.argv.find((a) => a.startsWith('--game='));
    if (timesFlag) return runTimesOnly();
    if (gameArg) return runSingleGame(gameArg.slice('--game='.length));

    const started = Date.now();
    const engineA = await createEngine();
    const engineB = await createEngine();
    console.log(`Moteur : ${engineA.name}`);

    const { rows, times } = await runPuzzles(engineA);
    const matches = await runMatches(engineA, engineB);
    engineA.terminate();
    engineB.terminate();

    const lines = [
        `# Calibration des niveaux — résultats mesurés`,
        '',
        `Généré par \`node tools/calibrate-levels.mjs\` le ${new Date().toISOString().slice(0, 10)} ` +
            `(${engineA.name}, durée ${Math.round((Date.now() - started) / 1000)} s).`,
        '',
        '## Réglages testés (js/config.js)',
        '',
        '| Niveau | Skill Level | Temps de recherche |',
        '| --- | --- | --- |',
        ...Object.values(DIFFICULTIES).map((l) => `| ${l.label} | ${l.skillLevel} | ${l.movetime} ms |`),
        '',
        `## A. Positions tactiques (bon coup trouvé, sur ${TRIES} essais)`,
        '',
        `| Position | ${rows.map((r) => r.level).join(' | ')} |`,
        `| --- | ${rows.map(() => '---').join(' | ')} |`,
        ...PUZZLES.map((p, i) => `| ${p.name} | ${rows.map((r) => r.scores[i]).join(' | ')} |`),
        `| **Total (sur ${PUZZLES.length * TRIES})** | ${rows.map((r) => `**${r.scores.reduce((s, x) => s + x, 0)}**`).join(' | ')} |`,
        '',
        '## B. Temps de réponse mesurés (ms)',
        '',
        '| Niveau | min | moyenne | max |',
        '| --- | --- | --- | --- |',
        ...Object.entries(times).map(([k, t]) => {
            const s = stats(t);
            return `| ${DIFFICULTIES[k].label} | ${s.min} | ${s.avg} | ${s.max} |`;
        }),
        '',
        `## C. Mini-matchs (${GAMES_PER_PAIR} parties par paire, couleurs alternées, limite ${MAX_PLIES} demi-coups)`,
        '',
        '| Rencontre | Victoires du plus fort | Victoires du plus faible | Nulles / limite |',
        '| --- | --- | --- | --- |',
        ...matches.map((m) => `| ${m.strongLabel} – ${m.weakLabel} | ${m.strongWins} | ${m.weakWins} | ${m.draws} |`),
    ];
    const output = process.argv.slice(2).find((a) => !a.startsWith('--'));
    const text = `${lines.join('\n')}\n`;
    if (output) writeFileSync(output, text);
    console.log(`\n${text}`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
