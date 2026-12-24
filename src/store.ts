/**
 * Where the app keeps what it remembers: same calls as the browser's storage.
 * Without a password (development), it is the browser's storage itself. Once unlocked, the values live in memory only
 * and are written encrypted (src/vault/session.ts): nothing personal stays readable in the browser.
 */
export const MAIN_STATE_KEY = 'fin-tracker-v2';
const KEY_PREFIXES = ['fin-tracker-', 'budget-', 'savings-history', 'perf-', 'portfolio-snapshots', 'networth-snapshots', 'rates-applied', 'ttf-list', 'noobtrack-'];
// Former per-account copies (`fin-tracker-v2-<user id>`) are only read once for migration.
const isLegacyUserKey = (k: string) => k.startsWith(`${MAIN_STATE_KEY}-`);
export const isAppKey = (k: string) => k === MAIN_STATE_KEY || (!isLegacyUserKey(k) && KEY_PREFIXES.some((p) => k.startsWith(p)));
/** Colours and zoom: needed before the password is typed, and nothing personal in them. */
const OPEN_KEYS = new Set(['noobtrack-appearance', 'noobtrack-theme', 'noobtrack-zoom']);
/** Written encrypted once there is a password. */
export const isPrivate = (k: string) => (isAppKey(k) || isLegacyUserKey(k)) && !OPEN_KEYS.has(k);

let memory: Map<string, string> | null = null;
let changed: () => void = () => {};

/** Keeps the private values in memory from now on; `onChange` is told of every change, to write them encrypted. */
export function holdInMemory(values: Record<string, string>, onChange: () => void) {
  memory = new Map(Object.entries(values).filter(([k]) => isPrivate(k)));
  changed = onChange;
}

const browserKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(Boolean);

export const store = {
  getItem: (k: string): string | null => (memory && isPrivate(k) ? memory.get(k) ?? null : localStorage.getItem(k)),
  setItem(k: string, v: string) {
    if (!memory || !isPrivate(k)) { localStorage.setItem(k, v); return; }
    if (memory.get(k) === v) return;
    memory.set(k, v);
    changed();
  },
  removeItem(k: string) {
    if (!memory || !isPrivate(k)) localStorage.removeItem(k);
    else if (memory.delete(k)) changed();
  },
  keys: (): string[] => (memory ? [...memory.keys(), ...browserKeys().filter((k) => !isPrivate(k))] : browserKeys()),
};

/** Values of the app still readable in the browser (kept before there was a password). */
export function readableValues(): Record<string, string> {
  return Object.fromEntries(browserKeys().filter((k) => isAppKey(k) || isPrivate(k)).map((k) => [k, localStorage.getItem(k) ?? '']));
}
export function eraseReadable() {
  for (const k of browserKeys()) if (isPrivate(k)) localStorage.removeItem(k);
}

/** Every key of the app as stored, whatever the way it is kept. */
export function allValues(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of store.keys()) if (isAppKey(k) || isPrivate(k)) { const v = store.getItem(k); if (v !== null) out[k] = v; }
  return out;
}

/** Fired when saving in the browser fails (storage full) and again when it works again. */
export const STORAGE_FULL_EVENT = 'noobtrack:storage-full';
export let storageFull = false;
export function setStorageFull(full: boolean) {
  if (full === storageFull && !full) return;
  storageFull = full;
  window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
}
