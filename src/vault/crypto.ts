import { gcm } from '@noble/ciphers/aes.js';

/**
 * The encrypted form of the data. A random data key encrypts everything (AES-256-GCM); that key is itself kept
 * encrypted once per way of opening: the password, the recovery key, Windows Hello. Changing the password therefore
 * only replaces its own entry. `head` travels with the data: any copy of the file can be opened on its own.
 */
export interface Wrapped { iv: string; key: string }
export interface Head {
  /** Same for all the files of one person's app. */
  id: string;
  pass: Wrapped & { salt: string; rounds: number };
  rescue: Wrapped & { salt: string };
  /** Windows Hello: which passkey to ask, and the value it turns into a secret. */
  hello?: Wrapped & { credential: string; salt: string };
  /** When the recovery key was made. */
  rescueAt: string;
}
export interface Sealed { noobitracker: 'chiffre'; v: 1; head: Head; iv: string; body: string }
export type Values = Record<string, string>;

/** OWASP's advice for PBKDF2 with SHA-256. */
const ROUNDS = 600_000;
const text = new TextEncoder();
export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromBase64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const isSealed = (v: unknown): v is Sealed => {
  const s = v as Sealed | null;
  return !!s && typeof s === 'object' && s.noobitracker === 'chiffre' && typeof s.body === 'string' && typeof s.head?.pass?.key === 'string';
};

/** Encrypted at once, without waiting: the last change must be written even while the window closes. */
export function seal(values: Values, key: Uint8Array, head: Head): Sealed {
  const iv = randomBytes(12);
  return { noobitracker: 'chiffre', v: 1, head, iv: toBase64(iv), body: toBase64(gcm(key, iv, text.encode(head.id)).encrypt(text.encode(JSON.stringify(values)))) };
}
/** Throws when the key is not the right one or when the file was altered. */
export function open(s: Sealed, key: Uint8Array): Values {
  return JSON.parse(new TextDecoder().decode(gcm(key, fromBase64(s.iv), text.encode(s.head.id)).decrypt(fromBase64(s.body)))) as Values;
}

const wrap = (key: Uint8Array, by: Uint8Array): Wrapped => { const iv = randomBytes(12); return { iv: toBase64(iv), key: toBase64(gcm(by, iv).encrypt(key)) }; };
/** The data key, or null when `by` is not the secret that wrapped it. */
const unwrap = (w: Wrapped, by: Uint8Array): Uint8Array | null => { try { return gcm(by, fromBase64(w.iv)).decrypt(fromBase64(w.key)); } catch { return null; } };

async function fromPassword(password: string, salt: Uint8Array, rounds: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', text.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, 256));
}
/** For secrets that are already long and random (recovery key, Windows Hello). */
async function fromSecret(secret: Uint8Array, salt: Uint8Array, use: string): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: text.encode(`noobitracker ${use}`) }, base, 256));
}

// ── Recovery key: 160 random bits, in 8 groups of 4, without the letters that look like figures ──
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRescueKey(): string {
  const chars = [...randomBytes(32)].map((b) => LETTERS[b & 31]).join('');
  return chars.match(/.{4}/g)!.join('-');
}
/** As typed by hand: spaces, small letters, O for 0, I or L for 1. Null when it is not a recovery key. */
export function readRescueKey(typed: string): Uint8Array | null {
  const s = typed.toUpperCase().replace(/[\s\-–—]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === 32 && [...s].every((c) => LETTERS.includes(c)) ? text.encode(s) : null;
}

export async function wrapPassword(key: Uint8Array, password: string): Promise<Head['pass']> {
  const salt = randomBytes(16);
  return { ...wrap(key, await fromPassword(password, salt, ROUNDS)), salt: toBase64(salt), rounds: ROUNDS };
}
export async function wrapRescue(key: Uint8Array, rescue: string): Promise<Head['rescue']> {
  const salt = randomBytes(16);
  return { ...wrap(key, await fromSecret(readRescueKey(rescue)!, salt, 'secours')), salt: toBase64(salt) };
}
export async function wrapHello(key: Uint8Array, secret: Uint8Array, credential: string, salt: Uint8Array): Promise<Head['hello']> {
  return { ...wrap(key, await fromSecret(secret, salt, 'hello')), credential, salt: toBase64(salt) };
}

export const openWithPassword = async (h: Head, password: string) => unwrap(h.pass, await fromPassword(password, fromBase64(h.pass.salt), h.pass.rounds));
export async function openWithRescue(h: Head, typed: string) {
  const k = readRescueKey(typed);
  return k ? unwrap(h.rescue, await fromSecret(k, fromBase64(h.rescue.salt), 'secours')) : null;
}
export const openWithHello = async (h: Head, secret: Uint8Array) => (h.hello ? unwrap(h.hello, await fromSecret(secret, fromBase64(h.hello.salt), 'hello')) : null);

/** A new data key, opened by this password and this recovery key. */
export async function newVault(password: string, rescue: string): Promise<{ key: Uint8Array; head: Head }> {
  const key = randomBytes(32);
  const [pass, res] = await Promise.all([wrapPassword(key, password), wrapRescue(key, rescue)]);
  return { key, head: { id: toBase64(randomBytes(9)), pass, rescue: res, rescueAt: new Date().toISOString().slice(0, 10) } };
}
