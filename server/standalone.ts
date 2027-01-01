/**
 * Noobtrack.exe : everything in one file for Windows (built with `npm run exe`).
 * - serves the app (dist/, embedded) on http://localhost:5173 ;
 * - answers the same /api/… routes as `npm run dev` (prices, search, rates, ECB) ;
 * - keeps a copy of the data in the "donnees" folder next to the .exe (/api/donnees),
 *   so that clearing the browser or changing browser loses nothing ;
 * - opens the app in its own window (Edge or Chrome "app" mode);
 * - has no console window (the .exe is marked as a Windows app) and stops by itself once
 *   no Noobtrack window has called /api/alive for a few minutes.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec, spawn } from 'node:child_process';
import { ROUTES } from './localApi';
import { cleanPlan, dropPlan, eveningCheck, readPlan, writePlan } from './evening';
import { listStatements, readStatement } from './statementsFolder';
import { addTask, notify, removeTask } from './windows/powershell';
import { applyUpdate, checkUpdate, cleanOldExe, updateProgress } from './update';

const FIRST_PORT = 5173;
let PORT = FIRST_PORT;
let URL_APP = `http://localhost:${PORT}/`;
// In the .exe, files packed with it live under __dirname; the data folder sits next to the .exe.
// dist/ sits next to the bundled server inside the .exe (build/dist), or one level up when run from the project.
const DIST = [path.join(__dirname, 'dist'), path.join(__dirname, '..', 'dist')].find((d) => fs.existsSync(path.join(d, 'index.html'))) ?? path.join(__dirname, 'dist');
const BASE = (process as unknown as { pkg?: unknown }).pkg ? path.dirname(process.execPath) : process.cwd();
const DATA_DIR = path.join(BASE, 'donnees');
const DATA_FILE = path.join(DATA_DIR, 'noobtrack.json');
const STATEMENTS_DIR = path.join(BASE, 'releves');
const LOG_FILE = path.join(BASE, 'Noobtrack-journal.txt');
const MAX_API_BODY = 64 * 1024;
declare const __APP_VERSION__: string;
/** Version of this Noobtrack (package.json, set when the .exe is built). */
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
const MAX_DATA_BODY = 50 * 1024 * 1024;
// Windows slows the timers of a minimised window down to one a minute: 3 minutes of silence
// means no window is open any more. Before the first call, the window gets 5 minutes to open.
const QUIET_STOP_MS = 3 * 60 * 1000;
const FIRST_CALL_MS = 5 * 60 * 1000;
let lastAlive = 0;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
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

/**
 * What the app's page may load and contact: itself, and YouTube's player. Even a faulty library could not send the data
 * anywhere else, and no website can show the app inside its own page.
 */
const INLINE = (() => {
  try { return [...fs.readFileSync(path.join(DIST, 'index.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(''); } catch { return ''; }
})();
const PROTECT = {
  'Content-Security-Policy': [
    "default-src 'self'", `script-src 'self' 'wasm-unsafe-eval'${INLINE}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    "connect-src 'self' data: blob:", "worker-src 'self' blob:", 'frame-src https://www.youtube-nocookie.com https://www.youtube.com', "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
};

/** `keep`: files whose name changes with their content (dist/assets), the only ones the browser may keep for good. */
function send(res: http.ServerResponse, status: number, body: string | Buffer, type = 'application/json', keep = false) {
  res.writeHead(status, { ...PROTECT, 'Content-Type': type, 'Cache-Control': type === 'application/json' ? 'no-store' : keep ? 'public, max-age=31536000, immutable' : 'no-cache' });
  res.end(body);
}

/**
 * Only the app's own page may talk to this server. A website can point its name at 127.0.0.1 to read the data from
 * another tab: its requests then carry its own name in Host (or in Origin), so anything but this computer is refused.
 */
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
function fromThisComputer(headers: http.IncomingHttpHeaders): boolean {
  if (!LOCAL.test(headers.host ?? '')) return false;
  if (!headers.origin) return true;
  try { return new URL(headers.origin).host === headers.host; } catch { return false; }
}

/** Time of the last save of the data file (ms), or null: the browser remembers it, to notice a save made elsewhere. */
const savedAt = () => (fs.existsSync(DATA_FILE) ? Math.round(fs.statSync(DATA_FILE).mtimeMs) : null);

/** The data file as it is: `abime` when its content cannot be read, `bloque` when Windows does not let it be opened. */
async function readData(): Promise<{ data: object | null; probleme?: 'abime' | 'bloque' }> {
  for (let i = 0; ; i++) {
    let raw: string;
    try { raw = fs.readFileSync(DATA_FILE, 'utf8'); } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { data: null };
      // An antivirus or a synchronised folder may hold it for a moment.
      if (i < 4) { await new Promise((r) => setTimeout(r, 200)); continue; }
      log(`données : fichier impossible à ouvrir (${(e as NodeJS.ErrnoException).code})`);
      return { data: null, probleme: 'bloque' };
    }
    const data = parsed(raw);
    if (!data) log('données : fichier abîmé');
    return data ? { data } : { data: null, probleme: 'abime' };
  }
}
function parsed(raw: string): object | null { try { const d = JSON.parse(raw); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; } catch { return null; } }

/** On the disk for good before it takes the place of the file: a power cut leaves the old one or the new one, never half of it. */
function writeWhole(file: string, text: string) {
  const fd = fs.openSync(`${file}.tmp`, 'w');
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(`${file}.tmp`, file);
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  if (!fromThisComputer(req.headers)) return send(res, 403, JSON.stringify({ error: 'refusé' }));
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);

  // Data file next to the .exe: written atomically (temp file, then rename), previous copy kept.
  if (urlPath === '/api/donnees') {
    if (req.method === 'GET') {
      return send(res, 200, JSON.stringify({ ...await readData(), folder: DATA_DIR, savedAt: savedAt() }));
    }
    if (req.method === 'PUT') {
      try {
        const raw = await readBody(req, MAX_DATA_BODY);
        const body = JSON.parse(raw);
        if (!body || typeof body !== 'object' || !body.data || typeof body.data !== 'object') throw new Error('format');
        fs.mkdirSync(DATA_DIR, { recursive: true });
        // The data the person did not keep (see DataChoice.tsx): put aside, the main file does not change.
        if (body.apart === true) {
          fs.mkdirSync(COPIES_DIR, { recursive: true });
          const name = `noobtrack-non-gardees-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`;
          fs.writeFileSync(path.join(COPIES_DIR, name), JSON.stringify(body.data));
          return send(res, 200, JSON.stringify({ ok: true, name }));
        }
        // Saved by another browser since this one last did: ask which to keep instead of writing over it.
        const at = savedAt();
        if (typeof body.vu === 'number' && at !== null && body.vu !== at) return send(res, 409, JSON.stringify({ error: 'fichier plus récent', savedAt: at }));
        if (fs.existsSync(DATA_FILE)) {
          // A damaged file is put aside as it is: it must never take the place of a good copy.
          if (body.abime === true || !parsed(fs.readFileSync(DATA_FILE, 'utf8'))) {
            fs.mkdirSync(COPIES_DIR, { recursive: true });
            fs.copyFileSync(DATA_FILE, path.join(COPIES_DIR, `noobtrack-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.abime`));
            log('données : fichier abîmé mis de côté et remplacé');
          } else {
            fs.copyFileSync(DATA_FILE, path.join(DATA_DIR, 'noobtrack-precedent.json'));
            keepDailyCopy(raw.length);
          }
        }
        writeWhole(DATA_FILE, JSON.stringify(body.data));
        return send(res, 200, JSON.stringify({ ok: true, at: savedAt() }));
      } catch (e) {
        return send(res, 400, JSON.stringify({ error: e instanceof Error ? e.message : 'erreur' }));
      }
    }
    return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
  }

  // The other files of the data folder: the app encrypts those made before there was a password.
  if (urlPath === '/api/copies') {
    const name = new URL(req.url ?? '/', URL_APP).searchParams.get('nom');
    if (req.method === 'GET' && !name) return send(res, 200, JSON.stringify({ noms: [...copyFiles().keys()], bonnes: goodCopies() }));
    const file = copyFiles().get(name ?? '');
    if (!file) return send(res, 404, JSON.stringify({ error: 'copie inconnue' }));
    try {
      if (req.method === 'GET') return send(res, 200, JSON.stringify({ data: JSON.parse(fs.readFileSync(file, 'utf8')) }));
      if (req.method !== 'PUT') return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
      const { data } = JSON.parse(await readBody(req, MAX_DATA_BODY));
      // Only an encrypted version may take the place of a copy.
      if (data?.noobitracker !== 'chiffre' || typeof data.body !== 'string') throw new Error('format');
      const { atime, mtime } = fs.statSync(file);
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
      fs.renameSync(`${file}.tmp`, file);
      fs.utimesSync(file, atime, mtime);
      return send(res, 200, '{"ok":true}');
    } catch (e) {
      return send(res, 400, JSON.stringify({ error: e instanceof Error ? e.message : 'erreur' }));
    }
  }

  // « Le soir, même appli fermée »: turned on, kept up to date and turned off by the app.
  if (urlPath === '/api/veille') {
    const possible = process.platform === 'win32' && !!(process as unknown as { pkg?: unknown }).pkg;
    if (req.method === 'GET') return send(res, 200, JSON.stringify({ possible, on: !!readPlan(DATA_DIR) }));
    if (req.method !== 'POST') return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
    try {
      const body = JSON.parse(await readBody(req, MAX_API_BODY)) as { action?: string; plan?: unknown };
      if (body.action === 'couper') { dropPlan(DATA_DIR); if (possible) await removeTask(); return send(res, 200, '{"ok":true,"on":false}'); }
      if (body.action === 'essai') { if (possible) await notify('Noobitracker peut te prévenir', 'Les notifications du soir s’afficheront ici.'); return send(res, 200, JSON.stringify({ ok: possible })); }
      const plan = cleanPlan(body.plan), before = readPlan(DATA_DIR);
      if (!plan) throw new Error('format');
      // The task is written again when the .exe has moved to another folder.
      if (possible && before?.exe !== process.execPath) await addTask(process.execPath, BASE);
      writePlan(DATA_DIR, { ...plan, exe: possible ? process.execPath : undefined, told: before?.told ?? {} });
      return send(res, 200, '{"ok":true,"on":true}');
    } catch (e) {
      log(`alertes du soir : ${e instanceof Error ? e.message : String(e)}`);
      return send(res, 500, JSON.stringify({ error: 'Windows a refusé' }));
    }
  }

  // Statements dropped in the « releves » folder.
  if (urlPath === '/api/releves') {
    const name = new URL(req.url ?? '/', URL_APP).searchParams.get('nom');
    if (req.method === 'GET' && name) { const pdf = readStatement(STATEMENTS_DIR, name); return pdf ? send(res, 200, pdf, 'application/pdf') : send(res, 404, JSON.stringify({ error: 'relevé inconnu' })); }
    if (req.method === 'GET') return send(res, 200, JSON.stringify({ dossier: STATEMENTS_DIR, releves: listStatements(STATEMENTS_DIR) }));
    if (req.method !== 'POST') return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
    // « Ouvrir le dossier »: made if needed, then shown in the file explorer.
    fs.mkdirSync(STATEMENTS_DIR, { recursive: true });
    if (process.platform === 'win32') spawn('explorer.exe', [STATEMENTS_DIR], { detached: true, stdio: 'ignore' }).unref();
    return send(res, 200, JSON.stringify({ ok: true, dossier: STATEMENTS_DIR }));
  }

  if (urlPath === '/api/update/avancee') return send(res, 200, JSON.stringify(updateProgress()));
  if (urlPath === '/api/update') {
    if (req.method === 'GET') {
      const { url: _u, sha: _s, ...info } = await checkUpdate(VERSION);
      void _u; void _s;
      return send(res, 200, JSON.stringify(info));
    }
    if (req.method === 'POST') {
      let code: unknown;
      try { code = (JSON.parse(await readBody(req, MAX_API_BODY)) as { code?: unknown } | null)?.code; } catch { /* no code: refused below */ }
      return send(res, 200, JSON.stringify(await applyUpdate(VERSION, code, log)));
    }
    return send(res, 405, JSON.stringify({ error: 'method not allowed' }));
  }

  if (urlPath === '/api/alive') {
    lastAlive = Date.now();
    return send(res, 200, '{"ok":true}');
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
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] ?? 'application/octet-stream', urlPath.startsWith('/assets/'));
  }
  return send(res, 200, fs.readFileSync(path.join(DIST, 'index.html')), TYPES['.html']);
}

/** A line in Noobtrack-journal.txt next to the .exe (what happened at the last launches). */
function log(msg: string) {
  try {
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()}  ${msg}\r\n`);
  } catch { /* read-only folder: the console still shows it */ }
}

/**
 * Copies of the data kept in "donnees/copies": the first save of each day keeps the file as it was
 * (the 7 latest days stay), and a save that would shrink the data a lot keeps the previous file
 * apart too, in case it is a mistake (a reset, a bad import).
 */
const COPIES_DIR = path.join(DATA_DIR, 'copies');
const DAYS_KEPT = 7;
/** Every copy of the data, by name: the previous save and « copies ». */
function copyFiles(): Map<string, string> {
  const all = new Map<string, string>(), before = path.join(DATA_DIR, 'noobtrack-precedent.json');
  if (fs.existsSync(before)) all.set(path.basename(before), before);
  if (fs.existsSync(COPIES_DIR)) for (const f of fs.readdirSync(COPIES_DIR)) if (f.endsWith('.json')) all.set(f, path.join(COPIES_DIR, f));
  return all;
}
/** The copies that can be read, the latest first: offered when the data file is damaged. */
function goodCopies(): { nom: string; at: number }[] {
  return [...copyFiles()].filter(([nom]) => !nom.includes('non-gardees')).flatMap(([nom, file]) => {
    try { const d = parsed(fs.readFileSync(file, 'utf8')); return d && Object.keys(d).length ? [{ nom, at: Math.round(fs.statSync(file).mtimeMs) }] : []; } catch { return []; }
  }).sort((a, b) => b.at - a.at);
}
function keepDailyCopy(newSize: number) {
  try {
    fs.mkdirSync(COPIES_DIR, { recursive: true });
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const daily = path.join(COPIES_DIR, `noobtrack-${day}.json`);
    if (!fs.existsSync(daily)) fs.copyFileSync(DATA_FILE, daily);
    const days = fs.readdirSync(COPIES_DIR).filter((f) => /^noobtrack-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    for (const f of days.slice(0, Math.max(0, days.length - DAYS_KEPT))) fs.rmSync(path.join(COPIES_DIR, f));
    const oldSize = fs.statSync(DATA_FILE).size;
    if (oldSize > 5000 && newSize < oldSize * 0.3) {
      fs.copyFileSync(DATA_FILE, path.join(COPIES_DIR, `noobtrack-avant-reduction-${day}-${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}.json`));
      log(`données fortement réduites (${oldSize} → ${newSize} octets) : l'ancien fichier est gardé dans ${COPIES_DIR}`);
    }
  } catch (e) {
    log(`copie du jour impossible : ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** A Windows message box (the .exe has no console to write in). */
function messageBox(text: string) {
  if (process.platform !== 'win32') return;
  const quoted = text.replace(/'/g, "''");
  try {
    spawn('powershell.exe', ['-NoProfile', '-Command',
      `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${quoted}', 'Noobitracker') | Out-Null`],
    { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  } catch { /* the journal has it */ }
}

/** On a problem: a message box on Windows, the console elsewhere; then stop. */
function fail(msg: string): never {
  log(`ERREUR : ${msg}`);
  if (process.platform === 'win32') {
    messageBox(`Noobitracker n’a pas pu démarrer :\n\n${msg.split('\n')[0]}\n\nDétails dans : ${LOG_FILE}`);
    setTimeout(() => process.exit(1), 3000);
    return undefined as never;
  }
  console.error('');
  console.error('  Noobitracker n’a pas pu démarrer :');
  console.error('  ' + msg);
  console.error('');
  console.error('  Ce message est aussi dans : ' + LOG_FILE);
  console.error('  Appuie sur Entrée pour fermer cette fenêtre.');
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(1));
  setTimeout(() => process.exit(1), 30 * 60 * 1000);
  return undefined as never;
}
process.on('uncaughtException', (e) => fail(e?.stack ?? String(e)));
process.on('unhandledRejection', (e) => fail(e instanceof Error ? e.stack ?? e.message : String(e)));

/** Chromium browsers that can open a page as its own window (--app), first one found wins. */
function appBrowsers(): string[] {
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean) as string[];
  const rel = [
    'Microsoft\\Edge\\Application\\msedge.exe',
    'Google\\Chrome\\Application\\chrome.exe',
    'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'Vivaldi\\Application\\vivaldi.exe',
  ];
  return rel.flatMap((r) => roots.map((root) => path.join(root, r))).filter((f) => { try { return fs.existsSync(f); } catch { return false; } });
}

/** Own window (Edge, Chrome, Brave or Vivaldi in "app" mode), else the default browser. */
function openWindow() {
  if (process.platform === 'win32') {
    const browser = appBrowsers()[0];
    if (browser) {
      log(`ouverture de la fenêtre ${URL_APP} avec ${browser}`);
      try {
        const child = spawn(browser, [`--app=${URL_APP}`], { detached: true, stdio: 'ignore' });
        child.on('error', (e) => { log(`échec (${e.message}) : navigateur par défaut`); exec(`start "" "${URL_APP}"`, { windowsHide: true }); });
        child.unref();
        return;
      } catch (e) {
        log(`échec (${e instanceof Error ? e.message : e}) : navigateur par défaut`);
      }
    } else log(`aucun Edge/Chrome/Brave/Vivaldi trouvé : navigateur par défaut pour ${URL_APP}`);
    exec(`start "" "${URL_APP}"`, { windowsHide: true });
  } else if (process.platform === 'darwin') exec(`open ${URL_APP}`);
  else exec(`xdg-open ${URL_APP}`, () => {});
}

/** Is a Noobtrack already answering on this port? */
function isNoobtrack(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/donnees', timeout: 1500 }, (res) => {
      res.resume();
      resolve((res.headers['content-type'] ?? '').includes('json'));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function listenOn(port: number): Promise<http.Server | null> {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => { handle(req, res).catch(() => send(res, 500, JSON.stringify({ error: 'erreur interne' }))); });
    srv.once('error', (e: NodeJS.ErrnoException) => { log(`port ${port} indisponible (${e.code ?? e.message})`); resolve(null); });
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

/** Stops the server once no window has called for a while (the .exe has no window of its own to close). */
function stopWhenClosed() {
  const started = Date.now();
  let lastTick = started;
  setInterval(() => {
    const now = Date.now();
    // Back from sleep: the windows have not had a chance to call yet.
    if (now - lastTick > 90_000) lastAlive = now;
    lastTick = now;
    const quiet = lastAlive ? now - lastAlive > QUIET_STOP_MS : now - started > FIRST_CALL_MS;
    if (quiet) { log('plus aucune fenêtre Noobitracker ouverte : arrêt'); process.exit(0); }
  }, 30_000);
}

async function main() {
  // Started by Windows in the evening: no window and no server, a look at the prices, then stop.
  if (process.argv.includes('--veille')) {
    try { await eveningCheck(DATA_DIR, (m) => (process.platform === 'win32' ? notify(m.title, m.text) : Promise.resolve(console.log(`${m.title} | ${m.text}`))), log); }
    catch (e) { log(`veille : ${e instanceof Error ? e.message : String(e)}`); }
    process.exit(0);
  }
  log(`démarrage de la version ${VERSION} (Node ${process.version}, ${process.platform}, dossier ${BASE})`);
  cleanOldExe();
  // Just updated: the previous version is closing; wait for it to free the address, and let its
  // window (already open) reload by itself instead of opening another one.
  const afterUpdate = process.argv.includes('--apres-maj');
  if (afterUpdate) for (let i = 0; i < 40 && (await isNoobtrack(FIRST_PORT)); i++) await new Promise((r) => setTimeout(r, 250));
  if (!fs.existsSync(path.join(DIST, 'index.html'))) fail(`fichiers de l’appli introuvables (${DIST})`);
  // Same address as before when possible (the browser keeps data per address); another one otherwise,
  // the data folder puts the data back in any case.
  for (let port = FIRST_PORT; port < FIRST_PORT + 20; port++) {
    if (await isNoobtrack(port)) {
      PORT = port; URL_APP = `http://localhost:${port}/`;
      console.log('Noobitracker est déjà ouvert : ouverture de la fenêtre.');
      openWindow();
      setTimeout(() => process.exit(0), 3000);
      return;
    }
    const srv = await listenOn(port);
    if (!srv) continue;
    PORT = port; URL_APP = `http://localhost:${port}/`;
    // Only this computer can reach it (never the local network): IPv6 loopback too, if present.
    const srv6 = http.createServer((req, res) => { handle(req, res).catch(() => send(res, 500, JSON.stringify({ error: 'erreur interne' }))); });
    srv6.on('error', () => { /* no IPv6 here: IPv4 is enough */ });
    srv6.listen(port, '::1');
    log(`prêt sur ${URL_APP}`);
    console.log('');
    console.log('  Noobitracker est ouvert : ' + URL_APP);
    console.log('  Tes données sont aussi copiées dans : ' + DATA_DIR);
    console.log('');
    console.log('  Garde cette fenêtre ouverte (tu peux la réduire) : elle va chercher les cours.');
    console.log('  Ferme-la pour quitter Noobitracker.');
    if (!process.argv.includes('--no-open') && !afterUpdate) openWindow();
    stopWhenClosed();
    return;
  }
  fail(`aucun port libre entre ${FIRST_PORT} et ${FIRST_PORT + 19}`);
}
void main();
