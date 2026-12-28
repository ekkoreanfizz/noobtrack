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

/** Nothing kept, another password or a browser without storage: an empty map, the prices are then read as the first time. */
export async function readKept(): Promise<Map<string, KeptSeries>> {
  try {
    const db = await base(), head = headNow();
    const v = await done(db.transaction(TABLE).objectStore(TABLE).get(ONE)) as { iv: Uint8Array; body: Uint8Array } | string | undefined;
    db.close();
    if (!v || (typeof v === 'string') !== !head) return new Map();
    const text = typeof v === 'string' ? v : new TextDecoder().decode(gcm(dataKey(), v.iv, bytes.encode(head!.id)).decrypt(v.body));
    return new Map(Object.entries(JSON.parse(text) as Record<string, KeptSeries>));
  } catch { return new Map(); }
}

export async function writeKept(all: Map<string, KeptSeries>): Promise<void> {
  try {
    const head = headNow(), text = JSON.stringify(Object.fromEntries([...all].filter(([, s]) => Date.now() - s.at < KEEP)));
    const iv = randomBytes(12), v = head ? { iv, body: gcm(dataKey(), iv, bytes.encode(head.id)).encrypt(bytes.encode(text)) } : text;
    const db = await base();
    await done(db.transaction(TABLE, 'readwrite').objectStore(TABLE).put(v, ONE));
    db.close();
  } catch { /* storage full or refused: read again at the next opening */ }
}
