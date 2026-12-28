import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes } from '@/vault/crypto';
import { dataKey, headNow } from '@/vault/session';

/**
 * Past prices of the lines, kept on this computer so that the curves show at once at the next opening.
 * Apart from the data (they can always be read again: neither the folder nor the copies need them) and encrypted
 * with the same key, since they tell which titles are held.
 */
export interface KeptSeries { /** Last reading (ms). */ at: number; /** Days since 1970, one after the other with `c`. */ d: number[]; c: number[] }
const BASE = 'noobitracker-cours', TABLE = 'cours', ONE = 'tout';
/** Titles no longer asked for a month are dropped. */
const KEEP = 31 * 864e5;

const base = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = r.onblocked = () => reject(r.error ?? new Error('base'));
});
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const bytes = new TextEncoder();

type Locked = { iv: Uint8Array; body: Uint8Array } | string;
function lock(text: string): Locked {
  const head = headNow();
  if (!head) return text;
  const iv = randomBytes(12);
  return { iv, body: gcm(dataKey(), iv, bytes.encode(head.id)).encrypt(bytes.encode(text)) };
}
/** Null: nothing, or written with another password. */
function unlock(v: Locked | undefined): string | null {
  const head = headNow();
  if (!v || (typeof v === 'string') !== !head) return null;
  try { return typeof v === 'string' ? v : new TextDecoder().decode(gcm(dataKey(), v.iv, bytes.encode(head!.id)).decrypt(v.body)); } catch { return null; }
}
async function inTable<T>(mode: IDBTransactionMode, run: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await base();
  try { return await done(run(db.transaction(TABLE, mode).objectStore(TABLE))); } finally { db.close(); }
}

/** Nothing kept, another password or a browser without storage: an empty map, the prices are then read as the first time. */
export async function readKept(): Promise<Map<string, KeptSeries>> {
  try { return new Map(Object.entries(JSON.parse(unlock(await inTable('readonly', (t) => t.get(ONE))) ?? '{}') as Record<string, KeptSeries>)); } catch { return new Map(); }
}

export async function writeKept(all: Map<string, KeptSeries>): Promise<void> {
  try {
    const v = lock(JSON.stringify(Object.fromEntries([...all].filter(([, s]) => Date.now() - s.at < KEEP))));
    await inTable('readwrite', (t) => t.put(v, ONE));
  } catch { /* storage full or refused: read again at the next opening */ }
}

// ── Other readings (sheet of a title, dividends): one part each, opened only when it is needed ──
/** Name of a part → where it is, under a name that says nothing, and when it was read. The list itself is encrypted. */
type List = Record<string, { id: string; at: number }>;
const LIST = 'liste', MOST = 60;
let list: Promise<List> | null = null, turn: Promise<unknown> = Promise.resolve();
const parts = () => (list ??= inTable('readonly', (t) => t.get(LIST)).then((v) => JSON.parse(unlock(v) ?? '{}') as List).catch((): List => ({})));

export interface Kept<T> { at: number; value: T }
export async function readPart<T>(name: string): Promise<Kept<T> | null> {
  try {
    const p = (await parts())[name], text = p ? unlock(await inTable('readonly', (t) => t.get(p.id))) : null;
    return text ? { at: p.at, value: JSON.parse(text) as T } : null;
  } catch { return null; }
}
/** One after the other: the list is written with each part. The oldest go beyond 60 parts or after a month. */
export function writePart(name: string, value: unknown, at = Date.now()): Promise<unknown> {
  turn = turn.then(async () => {
    const l = await parts(), id = l[name]?.id ?? crypto.randomUUID(), v = lock(JSON.stringify(value));
    await inTable('readwrite', (t) => t.put(v, id));
    l[name] = { id, at };
    const gone = Object.entries(l).sort((a, b) => b[1].at - a[1].at).filter(([, p], i) => i >= MOST || Date.now() - p.at > KEEP);
    gone.forEach(([n]) => { delete l[n]; });
    await inTable('readwrite', (t) => t.put(lock(JSON.stringify(l)), LIST));
    const used = new Set([ONE, LIST, ...Object.values(l).map((p) => p.id)]);
    // What is no longer in the list, or was left by another password.
    for (const k of await inTable('readonly', (t) => t.getAllKeys())) if (!used.has(String(k))) await inTable('readwrite', (t) => t.delete(k));
  }).catch(() => { /* storage full or refused: read again at the next opening */ });
  return turn;
}
