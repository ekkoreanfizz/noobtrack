/**
 * Noobtrack.exe : everything in one file for Windows (built with `npm run exe`).
 * - serves the app (dist/, embedded) on http://localhost:5173 ;
 * - answers the same /api/… routes as `npm run dev` (prices, search, rates, ECB) ;
 * - keeps a copy of the data in the "donnees" folder next to the .exe (/api/donnees),
 *   so that clearing the browser or changing browser loses nothing ;
 * - opens the app in its own window (Edge or Chrome "app" mode).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { ROUTES } from './localApi';

const PORT = 5173;
const URL_APP = `http://localhost:${PORT}/`;
// In the .exe, files packed with it live under __dirname; the data folder sits next to the .exe.
// dist/ sits next to the bundled server inside the .exe (build/dist), or one level up when run from the project.
const DIST = [path.join(__dirname, 'dist'), path.join(__dirname, '..', 'dist')].find((d) => fs.existsSync(path.join(d, 'index.html'))) ?? path.join(__dirname, 'dist');
const BASE = (process as unknown as { pkg?: unknown }).pkg ? path.dirname(process.execPath) : process.cwd();
const DATA_DIR = path.join(BASE, 'donnees');
const DATA_FILE = path.join(DATA_DIR, 'noobtrack.json');
const MAX_API_BODY = 64 * 1024;
const MAX_DATA_BODY = 50 * 1024 * 1024;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
};

function readBody(req: http.IncomingMessage, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { reject(new Error('trop gros')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res: http.ServerResponse, status: number, body: string | Buffer, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=31536000, immutable' });
  res.end(body);
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);

  // Data file next to the .exe: written atomically (temp file, then rename), previous copy kept.
  if (urlPath === '/api/donnees') {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      if (!fs.existsSync(DATA_FILE)) return send(res, 200, JSON.stringify({ data: null, folder: DATA_DIR }));
      return send(res, 200, JSON.stringify({ data: JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')), folder: DATA_DIR }));
    }
    if (req.method === 'PUT') {
      try {
        const raw = await readBody(req, MAX_DATA_BODY);
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || typeof parsed.data !== 'object') throw new Error('format');
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmp = `${DATA_FILE}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(parsed.data));
        if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, path.join(DATA_DIR, 'noobtrack-precedent.json'));
        fs.renameSync(tmp, DATA_FILE);
        return send(res, 200, JSON.stringify({ ok: true, at: Date.now() }));
      } catch (e) {
        return send(res, 400, JSON.stringify({ error: e instanceof Error ? e.message : 'erreur' }));
      }
    }
    return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
  }

  const route = ROUTES[urlPath];
  if (route) {
    if (req.method !== 'POST') return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
    try {
      const raw = await readBody(req, MAX_API_BODY);
      const { status, json } = await route(raw ? JSON.parse(raw) : {});
      return send(res, status, JSON.stringify(json));
    } catch (e) {
      return send(res, 400, JSON.stringify({ error: e instanceof Error ? e.message : 'bad request' }));
    }
  }

  // Static files; any other path gives the app (single page).
  const file = path.normalize(path.join(DIST, urlPath));
  if (file.startsWith(DIST) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] ?? 'application/octet-stream');
  }
  return send(res, 200, fs.readFileSync(path.join(DIST, 'index.html')), TYPES['.html']);
}

/** Own window: Edge (always on Windows 10/11) or Chrome in "app" mode, else the default browser. */
function openWindow() {
  if (process.platform === 'win32') {
    exec(`start "" msedge --app=${URL_APP}`, (err) => {
      if (err) exec(`start "" chrome --app=${URL_APP}`, (err2) => { if (err2) exec(`start "" ${URL_APP}`); });
    });
  } else if (process.platform === 'darwin') exec(`open ${URL_APP}`);
  else exec(`xdg-open ${URL_APP}`, () => {});
}

const server = http.createServer((req, res) => { handle(req, res).catch(() => send(res, 500, JSON.stringify({ error: 'erreur interne' }))); });
server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') {
    // Already running: just open a window.
    console.log('Noobtrack tourne déjà : ouverture de la fenêtre.');
    openWindow();
    setTimeout(() => process.exit(0), 1500);
  } else {
    console.error('Impossible de démarrer Noobtrack :', e.message);
    setTimeout(() => process.exit(1), 15000);
  }
});
// Only this computer can reach it (never the local network): IPv4 and IPv6 loopback.
const server6 = http.createServer((req, res) => { handle(req, res).catch(() => send(res, 500, JSON.stringify({ error: 'erreur interne' }))); });
server6.on('error', () => { /* no IPv6 on this computer: IPv4 is enough */ });
server.listen(PORT, '127.0.0.1', () => {
  server6.listen(PORT, '::1');
  console.log('');
  console.log('  Noobtrack est ouvert : ' + URL_APP);
  console.log('  Tes données sont aussi copiées dans : ' + DATA_DIR);
  console.log('');
  console.log('  Garde cette fenêtre ouverte (tu peux la réduire) : elle va chercher les cours.');
  console.log('  Ferme-la pour quitter Noobtrack.');
  if (!process.argv.includes('--no-open')) openWindow();
});
