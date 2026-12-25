import { allValues, MAIN_STATE_KEY, store } from '@/store';

/**
 * Noobtrack.exe keeps all the data in the "donnees" folder next to it (GET/PUT /api/donnees), encrypted by
 * src/vault/session.ts, which decides what to open with and when to save:
 * - if this browser has nothing yet but the folder has data, they are used;
 * - then every change is copied to the folder (a few seconds later);
 * - if the folder was saved from elsewhere since, its data are taken; when this browser has changes of its own too,
 *   the person chooses (see whichData).
 * With `npm run dev` there is no such folder: nothing happens.
 */
export const FILE_MIRROR_EVENT = 'noobtrack:file-mirror';
/** `failing`: the last saves did not reach the folder. */
export let fileMirror: { folder: string; savedAt: number | null; failing?: boolean } | null = null;

/**
 * What this browser knows of the folder: the time of the last save it made or took, and a fingerprint of its own data
 * then (to tell whether something was typed here since). Not part of the data, never saved with it.
 */
const SEEN_KEY = 'noobitracker-dossier-vu';
export interface Seen { at: number; sum: string }
export const sumOf = (raw: string): string => { let h = 5381; for (let i = 0; i < raw.length; i++) h = (Math.imul(h, 33) ^ raw.charCodeAt(i)) >>> 0; return `${raw.length}-${h.toString(36)}`; };
export const readSeen = (): Seen | null => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null'); return typeof v?.at === 'number' && typeof v.sum === 'string' ? v : null; } catch { return null; } };
export function markSeen(at: number | null, raw = store.getItem(MAIN_STATE_KEY) ?? '') {
  try { if (at) localStorage.setItem(SEEN_KEY, JSON.stringify({ at, sum: sumOf(raw) })); else localStorage.removeItem(SEEN_KEY); } catch { /* storage full: asked again next time */ }
}

/** Data differing between this browser and the folder: shown by DataChoice, before the app opens. */
export interface DataConflict { folder: Record<string, unknown>; local: Record<string, unknown>; savedAt: number }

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

/** `problem`: the data file is there but its content is damaged (`abime`), or it cannot be opened for now (`bloque`). */
export interface Folder { data: Record<string, unknown> | null; folder: string; savedAt: number | null; problem?: 'abime' | 'bloque' }

/** The folder's content, or null when there is none (development, or the app's server is stopped). */
export async function readFolder(): Promise<Folder | null> {
  try {
    const resp = await fetch('/api/donnees', { cache: 'no-store' });
    if (!resp.ok || !(resp.headers.get('content-type') ?? '').includes('json')) return null;
    const b = await resp.json();
    if (typeof b?.folder !== 'string') return null;
    return { data: b.data ?? null, folder: b.folder, savedAt: b.savedAt ?? null, ...(b.probleme ? { problem: b.probleme } : {}) };
  } catch { return null; }
}

const put = (body: object, keepalive = false) => fetch('/api/donnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });

/** Written to the folder now, whatever is there (`damaged`: what is there cannot be read, it is put aside). The time of the save; throws when it was not written. */
export async function saveToFolder(data: object, damaged = false): Promise<number> {
  const r = await put({ data, ...(damaged ? { abime: true } : {}) });
  if (!r.ok) throw new Error('dossier');
  return (await r.json()).at;
}
/** Kept in « donnees › copies », without touching the main file. */
export async function putAside(data: object): Promise<void> {
  if (!(await put({ data, apart: true })).ok) throw new Error('dossier');
}

/** Noobtrack.exe stops by itself a few minutes after the last window closes: tell it we are here. */
export function tellAlive() {
  const alive = () => { fetch('/api/alive', { cache: 'no-store' }).catch(() => {}); };
  alive();
  window.setInterval(alive, 20_000);
}

/**
 * Copies every change to the folder. `known`: time of the folder's save this window started from; the first save must
 * not pass over one made meanwhile. `body`: the data as written. `elsewhere`: someone else saved, this window must stop.
 * `push` saves at once and says whether the folder is up to date (`again`: even if no value changed, the password did).
 */
export interface Mirror { push: (leaving?: boolean, again?: boolean) => Promise<boolean>; stop: () => void }
export function startMirror(folder: string, known: number | undefined, body: () => object, elsewhere: () => void): Mirror {
  fileMirror = { folder, savedAt: null };
  let last = '', under: Promise<boolean> | null = null, stopped = false, failed = 0;
  const save = async (snap: string, seen: number | undefined, leaving: boolean): Promise<boolean> => {
    const raw = store.getItem(MAIN_STATE_KEY) ?? '', data = body();
    try {
      const r = await put({ data, ...(seen ? { vu: seen } : {}) }, leaving && JSON.stringify(data).length < 60000);
      if (r.ok) {
        last = snap; failed = 0;
        known = (await r.json())?.at ?? undefined;
        markSeen(known ?? null, raw);
        fileMirror = { folder, savedAt: Date.now() };
        window.dispatchEvent(new Event(FILE_MIRROR_EVENT));
        return true;
      }
      if (r.status === 409) { stopped = true; elsewhere(); return false; }
    } catch { /* server stopped: the next try is 3 seconds later */ }
    // Told only when it lasts: a restart or a file held for a moment is not worth a message.
    if (!leaving && ++failed === 3) { fileMirror = { folder, savedAt: fileMirror?.savedAt ?? null, failing: true }; window.dispatchEvent(new Event(FILE_MIRROR_EVENT)); }
    return false;
  };
  /** `leaving`: the window closes, the save under way (if any) is this window's own and must not hold back the last one. */
  const push = async (leaving = false, again = false): Promise<boolean> => {
    if (stopped) return false;
    if (under && !leaving) await under;
    const snap = JSON.stringify(allValues());
    if (snap === last && !again) return true;
    under = save(snap, under ? undefined : known, leaving);
    try { return await under; } finally { under = null; }
  };
  window.setInterval(() => { if (!under) void push(); }, 3000);
  window.addEventListener('pagehide', () => void push(true));
  return { push, stop: () => { stopped = true; } };
}
