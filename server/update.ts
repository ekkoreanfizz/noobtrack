import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

/**
 * One-click update of Noobtrack.exe from the GitHub releases of the project. A release carries the
 * new Noobtrack.exe and, in its notes, the file's SHA-256: the download is checked against it before
 * anything is replaced. Windows lets a running .exe be renamed (not overwritten): the old one becomes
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
      res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(data)) : reject(new Error(`GitHub : HTTP ${res.statusCode}`))));
    }).on('error', reject).on('timeout', function (this: { destroy: () => void }) { this.destroy(); reject(new Error('GitHub ne répond pas')); });
  });
}

/** Downloads a file, following GitHub's redirect to its storage. */
function download(url: string, to: string, hops = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Noobtrack', Accept: 'application/octet-stream' }, timeout: 30000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) {
        res.resume();
        download(res.headers.location, to, hops + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`téléchargement : HTTP ${res.statusCode}`)); return; }
      const out = fs.createWriteStream(to);
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve()));
      out.on('error', reject);
    }).on('error', reject);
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

/** Downloads, checks and swaps the .exe, then starts the new one. Only from the packaged .exe on Windows. */
export async function applyUpdate(current: string, log: (m: string) => void): Promise<{ ok: boolean; error?: string }> {
  const exe = process.execPath;
  if (!(process as unknown as { pkg?: unknown }).pkg || process.platform !== 'win32') return { ok: false, error: 'mise à jour possible seulement depuis Noobtrack.exe sous Windows' };
  const info = await checkUpdate(current);
  if (!info.available || !info.url) return { ok: false, error: info.error ?? 'pas de nouvelle version' };
  if (!info.sha) return { ok: false, error: 'la version publiée n’indique pas son empreinte SHA-256 : mise à jour refusée' };
  const dir = path.dirname(exe);
  const tmp = path.join(dir, 'Noobtrack-nouveau.exe');
  try {
    await download(info.url, tmp);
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
    fs.rmSync(tmp, { force: true });
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** At start: removes the .exe left by the last update. */
export function cleanOldExe() {
  try { fs.rmSync(path.join(path.dirname(process.execPath), OLD), { force: true }); } catch { /* still locked: next time */ }
}
