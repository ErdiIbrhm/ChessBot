/**
 * Le vrai moteur Stockfish embarqué, lancé dans un processus Node (tools/stockfish-node.cjs)
 * et présenté avec la même interface qu'un Web Worker : postMessage / onmessage / terminate.
 * Sert aux tests d'intégration (tests/engine.test.js) et à la calibration (tools/calibrate-levels.mjs).
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export function startRealEngine() {
    const launcher = fileURLToPath(new URL('./stockfish-node.cjs', import.meta.url));
    const child = spawn(process.execPath, [launcher], { stdio: ['pipe', 'pipe', 'ignore'] });
    const worker = {
        onmessage: null,
        onerror: null,
        postMessage: (line) => child.stdin.write(`${line}\n`),
        terminate: () => child.kill(),
    };
    createInterface({ input: child.stdout }).on('line', (line) => worker.onmessage?.({ data: line }));
    child.on('error', (error) => worker.onerror?.({ message: error.message }));
    return worker;
}
