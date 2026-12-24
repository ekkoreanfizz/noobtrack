import { appSnapshot, MAIN_STATE_KEY, writeSnapshot } from '@/backup';

/**
 * Noobtrack.exe keeps a copy of all the data in the "donnees" folder next to it
 * (GET/PUT /api/donnees). Here, in the browser:
 * - if this browser has nothing yet but the folder has data, they are put back;
 * - then every change is copied to the folder (a few seconds later).
 * - if the folder was saved from elsewhere since, its data are taken; when this browser has changes of its own too,
 *   the person chooses (see whichData);
 * With `npm run dev` there is no such folder: nothing happens.
 */
export const FILE_MIRROR_EVENT = 'noobtrack:file-mirror';
export let fileMirror: { folder: string; savedAt: number | null } | null = null;

/**
 * What this browser knows of the folder: the time of the last save it made or took, and a fingerprint of its own data
 * then (to tell whether something was typed here since). Not part of the data, never saved with it.
 */
const SEEN_KEY = 'noobitracker-dossier-vu';
export interface Seen { at: number; sum: string }
export const sumOf = (raw: string): string => { let h = 5381; for (let i = 0; i < raw.length; i++) h = (Math.imul(h, 33) ^ raw.charCodeAt(i)) >>> 0; return `${raw.length}-${h.toString(36)}`; };
const readSeen = (): Seen | null => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null'); return typeof v?.at === 'number' && typeof v.sum === 'string' ? v : null; } catch { return null; } };
export function markSeen(at: number | null, raw = localStorage.getItem(MAIN_STATE_KEY) ?? '') {
  try { if (at) localStorage.setItem(SEEN_KEY, JSON.stringify({ at, sum: sumOf(raw) })); else localStorage.removeItem(SEEN_KEY); } catch { /* storage full: asked again next time */ }
}

/** Data differing between this browser and the folder: shown by DataChoice, before the app opens. */
export interface DataConflict { folder: Record<string, unknown>; savedAt: number }

/**
 * Which data to open with. `folder`: this browser has nothing, or nothing new since the folder's data it knew, while the
 * folder moved on. Same accounts
 * but a later save: the folder too, it may hold more days of history. `browser`: changes made only here. `ask`: both changed on their side.
 */
export function whichData(local: string | null, folder: Record<string, unknown> | null, savedAt: number | null, seen: Seen | null): 'folder' | 'browser' | 'ask' {
  if (!local) return folder && Object.keys(folder).length ? 'folder' : 'browser';
  const theirs = folder?.[MAIN_STATE_KEY];
  if (!theirs || !savedAt) return 'browser';
  try { if (JSON.stringify(JSON.parse(local)) === JSON.stringify(theirs)) return seen && seen.at !== savedAt ? 'folder' : 'browser'; } catch { return 'ask'; }
  if (seen?.sum === sumOf(local)) return 'folder';
  return seen?.at === savedAt ? 'browser' : 'ask';
}

/** Puts the folder's data in this browser, in place of its own. */
export function takeFolder(folder: Record<string, unknown>, savedAt: number | null): number {
  // A key this browser has and the folder does not would mix the two.
  for (const k of Object.keys(appSnapshot())) if (!(k in folder)) localStorage.removeItem(k);
  const n = writeSnapshot(folder);
  markSeen(savedAt);
  return n;
}

export async function startFileMirror(): Promise<'restored' | 'on' | 'off' | DataConflict> {
  let body: { data: Record<string, unknown> | null; folder: string; savedAt?: number | null };
  try {
    const resp = await fetch('/api/donnees', { cache: 'no-store' });
    if (!resp.ok || !(resp.headers.get('content-type') ?? '').includes('json')) return 'off';
    body = await resp.json();
  } catch {
    return 'off';
  }
  fileMirror = { folder: body.folder, savedAt: null };
  const local = localStorage.getItem(MAIN_STATE_KEY);
  const savedAt = body.savedAt ?? null, which = whichData(local, body.data, savedAt, readSeen());
  if (which === 'ask') return { folder: body.data!, savedAt: savedAt! };
  if (which === 'folder' && takeFolder(body.data!, savedAt) > 0) return 'restored';

  // The folder as read at the start; the first save must not pass over one made meanwhile either.
  let known = savedAt ?? undefined;
  let last = '', busy = false, stopped = false;
  /** `leaving`: the window closes, the save under way (if any) is this window's own and must not hold back the last one. */
  const push = async (leaving = false) => {
    const snap = JSON.stringify(appSnapshot());
    if (snap === last || stopped || (busy && !leaving)) return;
    const seen = busy ? undefined : known, raw = localStorage.getItem(MAIN_STATE_KEY) ?? '';
    busy = true;
    try {
      const r = await fetch('/api/donnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: `{"data":${snap}${seen ? `,"vu":${seen}` : ''}}`, keepalive: snap.length < 60000 });
      if (r.ok) {
        last = snap;
        known = (await r.json())?.at ?? undefined;
        markSeen(known ?? null, raw);
        fileMirror = { folder: body.folder, savedAt: Date.now() };
        window.dispatchEvent(new Event(FILE_MIRROR_EVENT));
      } else if (r.status === 409) {
        // Another window of this browser may have just saved (same data here: nothing to ask, go on from its save).
        // Otherwise it is another browser: start again, which settles whose data to open with.
        const at = (await r.json())?.savedAt;
        await new Promise((ok) => setTimeout(ok, 1500));
        if (readSeen()?.at === at) known = at; else { stopped = true; window.location.reload(); }
      }
    } catch { /* server stopped: the next change tries again */ } finally { busy = false; }
  };
  void push();
  window.setInterval(() => void push(), 3000);
  window.addEventListener('pagehide', () => void push(true));
  // Noobtrack.exe stops by itself a few minutes after the last window closes: tell it we are here.
  const alive = () => { fetch('/api/alive', { cache: 'no-store' }).catch(() => {}); };
  alive();
  window.setInterval(alive, 20_000);
  return 'on';
}
