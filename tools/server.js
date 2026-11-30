/**
 * Serveur HTTP statique local, sans dépendance (modules Node intégrés uniquement).
 *
 * Pourquoi un serveur ? Les navigateurs refusent de lancer un Web Worker
 * et de charger des modules JavaScript depuis une page ouverte en file://.
 * Ce serveur sert simplement les fichiers du projet sur http://localhost,
 * sans Internet.
 *
 * Usage : node tools/server.js [port]   (port par défaut : 8080)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.argv[2]) || 8080;

/** Types MIME nécessaires (application/wasm est indispensable pour Stockfish). */
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
};

const server = createServer(async (request, response) => {
    const urlPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const relativePath = urlPath === '/' ? 'index.html' : urlPath;
    const filePath = normalize(join(ROOT, relativePath));

    // Empêche de sortir du dossier du projet (ex. /../../fichier).
    if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
        response.writeHead(403).end('Accès refusé');
        return;
    }

    try {
        const content = await readFile(filePath);
        const type = MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
        response.end(content);
    } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Fichier introuvable');
    }
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`ChessBot disponible sur http://localhost:${PORT}  (Ctrl+C pour arrêter)`);
});
