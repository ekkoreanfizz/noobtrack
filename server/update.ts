import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream';
import { spawn } from 'node:child_process';
import { isCodeOf } from './versionCode';

/**
 * One-click update of Noobtrack.exe from the GitHub releases of the project. A release carries the
 * new Noobtrack.exe and, in its notes, the file's SHA-256: the download is checked against it before
 * anything is replaced. Both are on GitHub, so the person also gives the version's code, received elsewhere (versionCode.ts). Windows lets a running .exe be renamed (not overwritten): the old one becomes
 * Noobtrack-ancien.exe, the new one takes its name and is started, the old one is removed at the next start.
 */
export const REPO = 'ekkoreanfizz/noobtrack';
const ASSET = 'Noobtrack.exe';
const OLD = 'Noobtrack-ancien.exe';

export interface UpdateInfo { current: string; latest: string | null; available: boolean; notes?: string; size?: number; error?: string }

/** "1.2.10" > "1.2.9": compares numbers part by part (a leading "v" is ignored). */
export function newer(a: string, b: string): boolean {
  const p = (v: string) => v.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

/** The SHA-256 written in a release's notes ("SHA256: 64 hex digits"). */
export function shaFromNotes(body: string): string | null {
  const m = /SHA-?256\s*:?\s*([a-f0-9]{64})/i.exec(body ?? '');
  return m ? m[1].toLowerCase() : null;
}

function getJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Noobtrack', Accept: 'application/vnd.github+json' }, timeout: 10000 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('error', () => reject(new Error('GitHub ne répond pas')));
      res.on('end', () => {
        if (res.statusCode !== 200) { reject(new Error(`GitHub : HTTP ${res.statusCode}`)); return; }
        try { resolve(JSON.parse(data)); } catch { reject(new Error('réponse de GitHub illisible')); }
      });
    }).on('error', reject).on('timeout', function (this: { destroy: () => void }) { this.destroy(); reject(new Error('GitHub ne répond pas')); });
  });
}

const CUT = 'le téléchargement s’est interrompu. Vérifie ta connexion, puis réessaie';

/**
 * Downloads a file, following GitHub's redirect to its storage. Gives up when the connection is cut, or when nothing
 * comes for `silence` ms. `get`: replaced in the tests. `onFile` receives the file being written (its `bytesWritten` = how far it is).
 */
export function download(url: string, to: string, silence = 30000, get: typeof https.get = https.get, hops = 0, onFile?: (f: fs.WriteStream) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = get(url, { headers: { 'User-Agent': 'Noobtrack', Accept: 'application/octet-stream' }, timeout: silence }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) {
        res.resume();
        download(res.headers.location, to, silence, get, hops + 1, onFile).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`téléchargement : HTTP ${res.statusCode}`)); return; }
      const file = fs.createWriteStream(to);
      onFile?.(file);
      pipeline(res, file, (e) => {
        if (!e) resolve();
        // ENOSPC, EACCES…: the disk, not the connection.
        else reject(new Error(/^E(NOSPC|ACCES|PERM|ROFS|BUSY)$/.test((e as NodeJS.ErrnoException).code ?? '') ? `impossible d’écrire le fichier (${(e as NodeJS.ErrnoException).code})` : CUT));
      });
    });
    req.on('error', () => reject(new Error(CUT)));
    req.on('timeout', () => req.destroy(new Error(CUT)));
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Release = { tag_name: string; body?: string; assets: { name: string; browser_download_url: string; size: number }[] };

export async function checkUpdate(current: string): Promise<UpdateInfo & { url?: string; sha?: string | null }> {
  try {
    const r = (await getJson(`https://api.github.com/repos/${REPO}/releases/latest`)) as Release;
    const asset = r.assets.find((a) => a.name === ASSET);
    const latest = r.tag_name.replace(/^v/i, '');
    return { current, latest, available: !!asset && newer(latest, current), notes: (r.body ?? '').replace(/SHA-?256\s*:?\s*[a-f0-9]{64}/i, '').trim(), size: asset?.size, url: asset?.browser_download_url, sha: shaFromNotes(r.body ?? '') };
  } catch (e) {
    return { current, latest: null, available: false, error: e instanceof Error ? e.message : String(e) };
  }
}

let running: ReturnType<typeof install> | null = null;
/** The file being downloaded and its published size; null once it is whole. */
let coming: { file: fs.WriteStream | null; size: number } | null = null;
/** Where the installation under way stands (null: none). The page asks while it waits. */
export function updateProgress(): { step: 'download' | 'install'; got: number; size: number } | null {
  if (!running) return null;
  return coming ? { step: 'download', got: coming.file?.bytesWritten ?? 0, size: coming.size } : { step: 'install', got: 0, size: 0 };
}

/** One installation at a time, even asked from two places. */
export function applyUpdate(current: string, code: unknown, log: (m: string) => void) {
  if (!running) {
    coming = { file: null, size: 0 };
    running = install(current, code, log).finally(() => { running = null; coming = null; });
  }
  return running;
}

/** Downloads, checks and swaps the .exe, then starts the new one. Only from the packaged .exe on Windows. */
async function install(current: string, code: unknown, log: (m: string) => void): Promise<{ ok: boolean; error?: string }> {
  const exe = process.execPath;
  if (!(process as unknown as { pkg?: unknown }).pkg || process.platform !== 'win32') return { ok: false, error: 'mise à jour possible seulement depuis Noobtrack.exe sous Windows' };
  const info = await checkUpdate(current);
  if (!info.available || !info.url) return { ok: false, error: info.error ?? 'pas de nouvelle version' };
  if (!info.sha) return { ok: false, error: 'la version publiée n’indique pas son empreinte SHA-256 : mise à jour refusée' };
  if (!isCodeOf(code, info.sha)) { log(`mise à jour ${info.latest} refusée : code faux`); return { ok: false, error: 'ce code n’est pas celui de cette version. Recopie-le depuis ton projet ; s’il est encore refusé, n’installe rien et préviens Claude' }; }
  const dir = path.dirname(exe);
  const tmp = path.join(dir, 'Noobtrack-nouveau.exe');
  try {
    coming = { file: null, size: info.size ?? 0 };
    await download(info.url, tmp, undefined, undefined, 0, (file) => { coming = { file, size: info.size ?? 0 }; });
    coming = null;
    const sha = crypto.createHash('sha256').update(fs.readFileSync(tmp)).digest('hex');
    if (sha !== info.sha) { fs.rmSync(tmp, { force: true }); return { ok: false, error: 'fichier téléchargé différent de celui publié (empreinte SHA-256) : mise à jour annulée' }; }
    const old = path.join(dir, OLD);
    fs.rmSync(old, { force: true });
    fs.renameSync(exe, old);
    try { fs.renameSync(tmp, exe); } catch (e) { fs.renameSync(old, exe); throw e; }
    log(`mise à jour ${current} → ${info.latest} : redémarrage`);
    // The new one waits for this one to free the port, then opens its window.
    setTimeout(() => {
      // pkg runs "process.execPath + args" as plain Node: the app's own entry (argv[1], inside the .exe)
      // must come first for the new .exe to start Noobtrack itself.
      spawn(exe, [process.argv[1], '--apres-maj'], { cwd: dir, detached: true, stdio: 'ignore', windowsHide: true }).unref();
      process.exit(0);
    }, 300);
    return { ok: true };
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* still held: written over next time */ }
    log(`mise à jour non faite : ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** At start: removes the .exe left by the last update. */
export function cleanOldExe() {
  try { fs.rmSync(path.join(path.dirname(process.execPath), OLD), { force: true }); } catch { /* still locked: next time */ }
}
