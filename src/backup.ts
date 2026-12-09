/**
 * Backup / restore of everything the app keeps in this browser.
 * With local storage only, this file is the user's single safety net:
 * clearing the browser data or changing browser/computer loses everything
 * that was not exported.
 */

export const MAIN_STATE_KEY = 'fin-tracker-v2';
const KEY_PREFIXES = ['fin-tracker-', 'budget-', 'savings-history', 'perf-', 'portfolio-snapshots', 'networth-snapshots'];
// Former per-account copies (`fin-tracker-v2-<user id>`) are only read once for migration.
const isLegacyUserKey = (k: string) => k.startsWith(`${MAIN_STATE_KEY}-`);
const isAppKey = (k: string) => k === MAIN_STATE_KEY || (!isLegacyUserKey(k) && KEY_PREFIXES.some((p) => k.startsWith(p)));

interface BackupFile {
  app: 'fin-tracker';
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}

export function exportBackup() {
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
  return entries.length;
}

/** Erase every key of the app from this browser. */
export function clearAllLocalData() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isAppKey(k)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}
