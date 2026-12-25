import { fileMirror, markSeen, putAside, readFolder, readSeen, saveToFolder, startMirror, whichData, type DataConflict, type Folder, type Mirror } from '@/fileStore';
import { allValues, eraseReadable, holdInMemory, isAppKey, isPrivate, MAIN_STATE_KEY, readableValues, setStorageFull } from '@/store';
import { isSealed, newVault, open, openWithPassword, seal, type Head, type Sealed, type Values } from '@/vault/crypto';
import { protectCopies } from '@/vault/copies';
import { startIdleLock } from '@/vault/idle';
import { takeWindow } from '@/vault/window';

/** The data of this browser, encrypted. */
const VAULT_KEY = 'noobitracker-coffre';
/** Why the lock screen shows again (this window only). */
const WHY_KEY = 'noobitracker-verrou';
export type LockReason = 'inactif' | 'ailleurs' | 'demande';

let session: { key: Uint8Array; head: Head } | null = null;
let mirror: Mirror | null = null;
let dirty = false, closed = false, timer = 0;

export const headNow = (): Head | null => session?.head ?? null;
export const dataKey = (): Uint8Array => session!.key;
export const sealedNow = (): Sealed => seal(allValues(), session!.key, session!.head);
/** The values of a file of this same app, without asking its password again; null when it belongs to another. */
export const openSame = (s: Sealed): Values | null => { if (session?.head.id !== s.head.id) return null; try { return open(s, session.key); } catch { return null; } };

const readVault = (): Sealed | null => { try { const v = JSON.parse(localStorage.getItem(VAULT_KEY) ?? 'null'); return isSealed(v) ? v : null; } catch { return null; } };
/** As kept by the browser: text values. Files made before there was a password hold them already read. */
export const asText = (data: Record<string, unknown>): Values => Object.fromEntries(Object.entries(data).filter(([k]) => isAppKey(k) || isPrivate(k)).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
const asRead = (values: Values): Record<string, unknown> => Object.fromEntries(Object.entries(values).map(([k, v]) => { try { return [k, JSON.parse(v)]; } catch { return [k, v]; } }));

function write() {
  if (!session || closed) return;
  dirty = false;
  window.clearTimeout(timer);
  try { localStorage.setItem(VAULT_KEY, JSON.stringify(sealedNow())); setStorageFull(false); } catch {
    // Browser storage full. With the folder, nothing is lost: an old copy left here would be taken for the latest data.
    if (fileMirror) localStorage.removeItem(VAULT_KEY); else setStorageFull(true);
  }
}
const onChange = () => { dirty = true; window.clearTimeout(timer); timer = window.setTimeout(write, 200); };

/** Everything written, in the browser and in the folder. False when the folder could not be reached. */
export async function saveNow(): Promise<boolean> { if (!session) return true; write(); return mirror ? mirror.push() : true; }

/** The data key goes with the page: nothing can be read again without unlocking. */
function leave(why: LockReason) {
  closed = true;
  mirror?.stop();
  sessionStorage.setItem(WHY_KEY, why);
  window.location.reload();
}

export async function lock(why: LockReason) {
  if (!session || closed) return;
  if (dirty) write();
  await Promise.race([mirror?.push(), new Promise((r) => setTimeout(r, 2000))]);
  leave(why);
}
export function lockReason(): LockReason | null { const w = sessionStorage.getItem(WHY_KEY) as LockReason | null; sessionStorage.removeItem(WHY_KEY); return w; }

/** What to show first. `open`: development, no folder and no password. */
export type Start = { kind: 'open' } | { kind: 'create' } | { kind: 'locked'; head: Head } | { kind: 'damaged' | 'blocked' };
/** The data are kept in a folder: the app must not go on without it. */
let inFolder = false;

export async function prepare(): Promise<Start> {
  const folderAtStart = await readFolder();
  inFolder = !!folderAtStart;
  if (folderAtStart?.problem) return { kind: folderAtStart.problem === 'abime' ? 'damaged' : 'blocked' };
  const theirs = folderAtStart?.data, mine = readVault();
  if (isSealed(theirs)) return { kind: 'locked', head: theirs.head };
  if (mine) return { kind: 'locked', head: mine.head };
  if (!folderAtStart) return { kind: 'open' };
  return { kind: 'create' };
}

/** The data to go on with, or the two sets the person must choose from. */
function decide(mine: Values, theirs: Values, savedAt: number | null): { values: Values; conflict: DataConflict | null; folder: boolean } {
  const folder = asRead(theirs), which = whichData(mine[MAIN_STATE_KEY] ?? null, folder, savedAt, readSeen());
  return { values: which === 'folder' ? theirs : mine, folder: which === 'folder', conflict: which === 'ask' ? { folder, local: asRead(mine), savedAt: savedAt! } : null };
}

/** Asks the person which data to keep; true for the folder's. */
export type Ask = (c: DataConflict) => Promise<boolean>;

/** The data key of the lock screen's `head`, found by `opener`; the app can start when this returns true. */
export async function unlock(head: Head, opener: (h: Head) => Promise<Uint8Array | null>, ask: Ask): Promise<boolean> {
  const key = await opener(head);
  if (!key) return false;
  await begin();
  // Read again: the window that gave up its place has just saved.
  const f = await readFolder(), theirs = f?.data, mine = readVault();
  if (f?.problem === 'abime') throw new Error('illisible');
  if (f?.problem || (!f && inFolder)) throw new Error('dossier');
  const main = isSealed(theirs) ? theirs : mine;
  if (!main) throw new Error('introuvable');
  const read = (s: Sealed) => { try { return open(s, key); } catch { return null; } };
  const folder = isSealed(theirs) ? read(theirs) : asText(theirs ?? {});
  let local = mine ? read(mine) : readableValues();
  if (!folder || (!local && main === mine)) throw new Error('illisible');
  // Data of another password left in this browser: kept aside as they are, still encrypted.
  if (!local) { await putAside(mine!); local = {}; }
  session = { key, head: main.head };
  await chooseAndStart(local, folder, f, ask);
  return true;
}

/** First time: the data already there are encrypted, checked, and only then removed in their readable form. */
export async function create(password: string, rescue: string, ask: Ask): Promise<void> {
  const made = await newVault(password, rescue);
  // Never go further with a password that would not open again.
  if (!(await openWithPassword(made.head, password))) throw new Error('verification');
  await begin();
  session = made;
  const f = await readFolder();
  if (!f || f.problem) throw new Error('dossier');
  await chooseAndStart(readableValues(), asText(f.data ?? {}), f, ask);
}

const begin = () => takeWindow(() => void lock('ailleurs'), () => leave('ailleurs'));

async function chooseAndStart(mine: Values, theirs: Values, f: Folder | null, ask: Ask) {
  const d = decide(mine, theirs, f?.savedAt ?? null);
  let values = d.values, fromFolder = d.folder;
  const { key, head } = session!;
  if (d.conflict) {
    fromFolder = await ask(d.conflict);
    values = fromFolder ? theirs : mine;
    await putAside(seal(fromFolder ? mine : theirs, key, head));
  }
  const sealed = seal(values, key, head), same = (s: unknown) => isSealed(s) && JSON.stringify(open(s, key)) === JSON.stringify(values);
  if (!same(JSON.parse(JSON.stringify(sealed)))) throw new Error('verification');
  let known = f?.savedAt ?? undefined;
  if (f && !(isSealed(f.data) && fromFolder)) {
    known = await saveToFolder(sealed);
    if (!same((await readFolder())?.data)) throw new Error('verification');
  }
  // Colours and zoom are not hidden: the folder's go back to the browser as they are.
  if (fromFolder) for (const [k, v] of Object.entries(values)) if (!isPrivate(k)) localStorage.setItem(k, v);
  if (f) eraseReadable();
  holdInMemory(values, onChange);
  if (f) mirror = startMirror(f.folder, known, sealedNow, () => void lock('ailleurs'));
  write();
  if (!f && localStorage.getItem(VAULT_KEY)) eraseReadable();
  markSeen(known ?? null);
  window.addEventListener('pagehide', () => { if (dirty) write(); });
  startIdleLock(() => void lock('inactif'));
  if (f) void protectCopies(key, head).catch(() => {});
}

/** Another password, recovery key or Windows Hello: written everywhere, or not at all. */
export async function changeHead(patch: Partial<Head>): Promise<void> {
  const before = session!.head, head = { ...before, ...patch };
  if (!head.hello) delete head.hello;
  session!.head = head;
  if (mirror && !(await mirror.push(false, true))) { session!.head = before; throw new Error('dossier'); }
  if (mirror) void protectCopies(session!.key, head).catch(() => {});
  write();
}

/** What the data can be taken back from when their file is damaged, the latest first. `name` null: the copy of this browser. */
export interface GoodCopy { name: string | null; at: number }
export async function goodCopies(): Promise<GoodCopy[]> {
  const found = (await (await fetch('/api/copies', { cache: 'no-store' })).json()).bonnes as { nom: string; at: number }[];
  const all: GoodCopy[] = found.map((c) => ({ name: c.nom, at: c.at })), seen = readSeen();
  // Without the time of its last save, nothing says how old it is: last in the list.
  if (readVault()) all.push({ name: null, at: seen?.at ?? 0 });
  // Same moment: this browser holds what was typed last, the folder's copy is the save before.
  all.sort((a, b) => b.at - a.at || (a.name === null ? -1 : 1));
  // Two copies of the same minute would read the same on the screen: the latest is enough.
  const minute = (c: GoodCopy) => Math.floor(c.at / 60000);
  return all.filter((c, i) => all.findIndex((x) => minute(x) === minute(c)) === i);
}

/** Puts a copy (null: nothing, start again) in the place of the damaged file, itself put aside. Then the app starts as usual. */
export async function takeBack(copy: GoodCopy | null): Promise<void> {
  const mine = readVault();
  if (copy && copy.name === null) await saveToFolder(mine!, true);
  else {
    const data = copy ? (await (await fetch(`/api/copies?nom=${encodeURIComponent(copy.name!)}`, { cache: 'no-store' })).json()).data : {};
    if (!data || typeof data !== 'object') throw new Error('copie');
    // This browser's data are kept too, still encrypted: another copy was preferred.
    if (mine) await putAside(mine);
    await saveToFolder(data, true);
    localStorage.removeItem(VAULT_KEY);
  }
  window.location.reload();
}

/** Both the password and the recovery key are lost: the encrypted data are put aside, the app starts empty. */
export async function startOver(): Promise<void> {
  const f = await readFolder();
  if (f) {
    if (isSealed(f.data)) await putAside(f.data);
    await saveToFolder({});
  }
  localStorage.removeItem(VAULT_KEY);
  eraseReadable();
  markSeen(null);
  window.location.reload();
}
