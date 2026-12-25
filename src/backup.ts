import { allValues, isAppKey, isPrivate, MAIN_STATE_KEY, store } from '@/store';
import { isSealed, open, openWithPassword, openWithRescue, type Sealed } from '@/vault/crypto';
import { asText, headNow, openSame, saveNow, sealedNow } from '@/vault/session';

/** Backup / restore of everything the app keeps, in one file (encrypted once there is a password). */
export { MAIN_STATE_KEY };

export const LAST_BACKUP_KEY = 'noobtrack-last-backup';
export const FIRST_SEEN_KEY = 'noobtrack-since';

/** Days since the last backup (or since the app was first used, if never backed up). */
export function daysSinceBackup(now = Date.now()): { days: number; never: boolean } {
  const last = Number(store.getItem(LAST_BACKUP_KEY)) || 0;
  const since = last || Number(store.getItem(FIRST_SEEN_KEY)) || now;
  return { days: Math.floor((now - since) / 86400000), never: !last };
}
export const BACKUP_EVENT = 'noobtrack-backup';
/** Remind to back up every N days (0 = never). */
export const REMIND_DAYS_KEY = 'noobtrack-backup-remind-days';
export const remindDays = (): number => {
  const raw = store.getItem(REMIND_DAYS_KEY);
  const v = raw === null ? 30 : Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : 30;
};

interface BackupFile {
  app: 'fin-tracker';
  version: 1 | 2;
  exportedAt: string;
  /** Version 1: readable values. Version 2: encrypted ones. */
  data?: Record<string, unknown>;
  coffre?: Sealed;
}

export function exportBackup() {
  const exportedAt = new Date().toISOString();
  const readable = () => { const data: Record<string, unknown> = {}; for (const [k, v] of Object.entries(allValues())) try { data[k] = JSON.parse(v); } catch { data[k] = v; } return data; };
  const file: BackupFile = headNow() ? { app: 'fin-tracker', version: 2, exportedAt, coffre: sealedNow() } : { app: 'fin-tracker', version: 1, exportedAt, data: readable() };
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `patrimoine-sauvegarde-${exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  store.setItem(LAST_BACKUP_KEY, String(Date.now()));
  window.dispatchEvent(new Event(BACKUP_EVENT));
}

/** The backup was made with another password: ask for it (or for its recovery key). */
export class NeedsPassword extends Error { constructor(wrong: boolean) { super(wrong ? 'Ce n’est pas le mot de passe de cette sauvegarde.' : 'Cette sauvegarde a un autre mot de passe.'); } }

async function openBackup(s: Sealed, secret?: string): Promise<Record<string, string>> {
  const mine = openSame(s);
  if (mine) return mine;
  if (!secret) throw new NeedsPassword(false);
  const key = await openWithPassword(s.head, secret) ?? await openWithRescue(s.head, secret);
  if (!key) throw new NeedsPassword(true);
  return open(s, key);
}

/**
 * Accepts a backup produced by exportBackup(), a file of the « donnees » folder, or the raw app state
 * (an object with `years` and `currentYear`) copied from the former online app.
 * Returns the number of keys restored; throws with a French message otherwise.
 */
export async function importBackup(file: File, secret?: string): Promise<number> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("Ce fichier n'est pas un JSON valide.");
  }
  const obj = parsed as Partial<BackupFile> & { years?: unknown; currentYear?: unknown };

  let entries: Record<string, string>, whole = true;
  if (isSealed(obj?.coffre)) entries = await openBackup(obj.coffre, secret);
  else if (isSealed(obj)) entries = await openBackup(obj, secret);
  else if (obj && obj.app === 'fin-tracker' && obj.data && typeof obj.data === 'object') entries = asText(obj.data);
  else if (obj && typeof obj.years === 'object' && typeof obj.currentYear === 'number') { entries = { [MAIN_STATE_KEY]: JSON.stringify(obj) }; whole = false; }
  else if (obj && typeof obj === 'object' && MAIN_STATE_KEY in obj) entries = asText(obj as Record<string, unknown>);
  else throw new Error("Format non reconnu : ce n'est ni une sauvegarde de l'appli, ni des données exportées de l'ancienne version.");
  const list = Object.entries(entries).filter(([k]) => isAppKey(k));
  if (list.length === 0) throw new Error('La sauvegarde est vide.');

  // A whole backup replaces everything: what it does not hold (a setting changed since) must not stay.
  const kept = new Set(list.map(([k]) => k));
  if (whole) for (const k of store.keys()) if (isAppKey(k) && !kept.has(k)) store.removeItem(k);
  for (const [k, v] of list) store.setItem(k, v);
  store.setItem(LAST_BACKUP_KEY, String(Date.now()));
  await saveNow();
  return list.length;
}

/** Erase every value of the app, in this browser and in its folder. The password stays. */
export async function clearAllLocalData(): Promise<void> {
  for (const k of store.keys()) if (isAppKey(k) || isPrivate(k)) store.removeItem(k);
  await saveNow();
}
