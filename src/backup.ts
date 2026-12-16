/**
 * Backup / restore of everything the app keeps in this browser.
 * With local storage only, this file is the user's single safety net:
 * clearing the browser data or changing browser/computer loses everything
 * that was not exported.
 */

export const MAIN_STATE_KEY = 'fin-tracker-v2';
const KEY_PREFIXES = ['fin-tracker-', 'budget-', 'savings-history', 'perf-', 'portfolio-snapshots', 'networth-snapshots', 'rates-applied', 'ttf-list', 'noobtrack-'];

export const LAST_BACKUP_KEY = 'noobtrack-last-backup';
export const FIRST_SEEN_KEY = 'noobtrack-since';

/** Days since the last backup (or since the app was first used, if never backed up). */
export function daysSinceBackup(now = Date.now()): { days: number; never: boolean } {
  const last = Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0;
  const since = last || Number(localStorage.getItem(FIRST_SEEN_KEY)) || now;
  return { days: Math.floor((now - since) / 86400000), never: !last };
}
export const BACKUP_EVENT = 'noobtrack-backup';
/** Remind to back up every N days (0 = never). */
export const REMIND_DAYS_KEY = 'noobtrack-backup-remind-days';
export const remindDays = (): number => {
  const raw = localStorage.getItem(REMIND_DAYS_KEY);
  const v = raw === null ? 30 : Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : 30;
};
// Former per-account copies (`fin-tracker-v2-<user id>`) are only read once for migration.
const isLegacyUserKey = (k: string) => k.startsWith(`${MAIN_STATE_KEY}-`);
const isAppKey = (k: string) => k === MAIN_STATE_KEY || (!isLegacyUserKey(k) && KEY_PREFIXES.some((p) => k.startsWith(p)));

interface BackupFile {
  app: 'fin-tracker';
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}

/** Every key of the app in this browser, as stored (JSON values parsed). */
export function appSnapshot(): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !isAppKey(k)) continue;
    const raw = localStorage.getItem(k);
    if (raw == null) continue;
    try {
      data[k] = JSON.parse(raw);
    } catch {
      data[k] = raw;
    }
  }
  // Values the browser refused to store (storage full): the backup and the "donnees" copy still get them.
  for (const [k, v] of unsaved) data[k] = v;
  return data;
}

/** Latest values that could not be written to the browser's storage, by key. */
export const unsaved = new Map<string, unknown>();

/** Writes a snapshot back into this browser (only the app's keys). */
export function writeSnapshot(data: Record<string, unknown>): number {
  let n = 0;
  for (const [k, v] of Object.entries(data)) {
    if (!isAppKey(k)) continue;
    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    n++;
  }
  return n;
}

export function exportBackup() {
  const data = appSnapshot();
  const file: BackupFile = { app: 'fin-tracker', version: 1, exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `patrimoine-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
  window.dispatchEvent(new Event(BACKUP_EVENT));
}

/**
 * Accepts either a backup produced by exportBackup(), or the raw app state
 * (an object with `years` and `currentYear`) copied from the former online app.
 * Returns the number of keys restored; throws with a French message otherwise.
 */
export async function importBackup(file: File): Promise<number> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("Ce fichier n'est pas un JSON valide.");
  }
  const obj = parsed as Partial<BackupFile> & { years?: unknown; currentYear?: unknown };

  let entries: [string, unknown][];
  if (obj && obj.app === 'fin-tracker' && obj.data && typeof obj.data === 'object') {
    entries = Object.entries(obj.data).filter(([k]) => isAppKey(k));
  } else if (obj && typeof obj.years === 'object' && typeof obj.currentYear === 'number') {
    entries = [[MAIN_STATE_KEY, obj]];
  } else {
    throw new Error("Format non reconnu : ce n'est ni une sauvegarde de l'appli, ni des données exportées de l'ancienne version.");
  }
  if (entries.length === 0) throw new Error('La sauvegarde est vide.');

  for (const [k, v] of entries) {
    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
  return entries.length;
}

/** Erase every key of the app from this browser. */
export async function clearAllLocalData(): Promise<void> {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isAppKey(k)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  // Noobtrack.exe keeps a copy in its "donnees" folder: empty it too, or it would come back.
  try {
    await fetch('/api/donnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) });
  } catch { /* no data folder (development) */ }
}
