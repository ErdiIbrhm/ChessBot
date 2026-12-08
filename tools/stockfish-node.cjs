/**
 * Lance le moteur Stockfish embarqué (vendor/stockfish) dans Node.js, en ligne de commande UCI :
 * une commande par ligne sur l'entrée standard, les réponses sur la sortie standard.
 *
 * Utilisé uniquement pour les tests d'intégration et la calibration des niveaux
 * (le navigateur, lui, exécute le même fichier dans un Web Worker).
 *
 * Pourquoi ce lanceur ? package.json déclare le projet en modules ES (« type": "module ») ;
 * le fichier du moteur, écrit en CommonJS, doit donc être chargé explicitement comme CommonJS.
 *
 * Usage : node tools/stockfish-node.cjs
 */
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const enginePath = path.join(__dirname, '..', 'vendor', 'stockfish', 'stockfish-19-lite-single.js');
const engineModule = new Module(enginePath, module);
engineModule.filename = enginePath;
engineModule.paths = Module._nodeModulePaths(path.dirname(enginePath));
engineModule._compile(fs.readFileSync(enginePath, 'utf8'), enginePath);

// Le moteur écrit ses réponses sur la sortie standard ; on lui transmet chaque ligne reçue.
const engine = engineModule.exports();
readline.createInterface({ input: process.stdin }).on('line', (line) => {
    if (line) engine.processCommand(line);
    if (line === 'quit') process.exit(0);
}).on('close', () => process.exit(0));
