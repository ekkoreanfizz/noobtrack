import { useEffect, useRef, useState } from 'react';
import type { AppState, RealOp } from '@/types';
import { headNow } from '@/vault/session';
import { store } from '@/store';
import { uid } from '@/format';
import { labelOf } from '@/statementBanks';
import { opKey, proposeCategory, type StatementOp } from '@/statementImport';
import { findKnown } from '@/statementKnown';
import { settleOwn } from '@/ownTransfers';

/**
 * « Lire tes banques automatiquement » (Réglages › Général), off until the user turns it on. Through Enable Banking, with the user's
 * own free application there. Its key lives with the encrypted data: read only while the app is open, never by the evening check.
 */
export interface BankAccount { uid: string; hash: string; /** Last 4 characters of the IBAN. */ end: string }
export interface BankLink {
  /** Name of the bank at Enable Banking. */
  name: string; session: string; /** End of the user's agreement (ISO). */ until: string; accounts: BankAccount[];
  /** Operations of the last days already read: one the user deletes from the budget must not come back. */
  seen: string[];
  last?: { at: number; added: number }; failed?: { at: number; code: string };
}
export interface BankLinks { on: boolean; app?: string; pem?: string; links: BankLink[]; /** Waiting for the address the bank sends back to. */ asking?: { state: string; bank: string; url: string } }
export interface Bank { name: string; recent: boolean; days: number }
interface Read { status: string; side: string; amount: string; currency: string; date: string; ref: string; text: string[]; party: string }

const KEY = 'noobtrack-banques', EVENT = 'noobtrack:banques', DAY_MS = 86_400_000;
export const RETURN_URL = 'https://localhost/noobtrack';
/** Without the presence of the user proven to them, most banks allow 4 reads a day. */
const EVERY_MS = 6 * 3_600_000;
const FIRST_DAYS = 60, AGAIN_DAYS = 10;

export const readLinks = (): BankLinks => { try { return { on: false, links: [], ...(JSON.parse(store.getItem(KEY) ?? 'null') as Partial<BankLinks> | null) }; } catch { return { on: false, links: [] }; } };
export function saveLinks(fn: (b: BankLinks) => BankLinks) { store.setItem(KEY, JSON.stringify(fn(readLinks()))); window.dispatchEvent(new CustomEvent(EVENT)); }
export function useLinks(): BankLinks {
  const [b, setB] = useState(readLinks);
  useEffect(() => { const on = () => setB(readLinks()); window.addEventListener(EVENT, on); return () => window.removeEventListener(EVENT, on); }, []);
  return b;
}
/** Only once the data are encrypted: the key must never be written readable. */
export const linksPossible = () => headNow() !== null;

/* ── The key and the pass ── */
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const len = (n: number) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
/** PKCS#8 bytes of a private key file; the older "RSA PRIVATE KEY" form is wrapped. Null when it is something else. */
export function keyBytes(pem: string): Uint8Array | null {
  const m = /-----BEGIN (RSA )?PRIVATE KEY-----([\sA-Za-z0-9+/=]+)-----END \1?PRIVATE KEY-----/.exec(pem);
  if (!m) return null;
  let raw: number[];
  try { raw = [...atob(m[2].replace(/\s/g, ''))].map((c) => c.charCodeAt(0)); } catch { return null; }
  if (!m[1]) return new Uint8Array(raw);
  const body = [0x02, 1, 0, 0x30, 13, 0x06, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 0x05, 0, 0x04, ...len(raw.length), ...raw];
  return new Uint8Array([0x30, ...len(body.length), ...body]);
}
/** The name of the key file is the number of the application ("… (1).pem" when downloaded twice). */
export const appOf = (fileName: string) => /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(fileName)?.[0].toLowerCase() ?? null;
export async function makePass(app: string, pem: string, now = Date.now()): Promise<string> {
  const bytes = keyBytes(pem);
  if (!bytes) throw new BankError('CLE');
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, text = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  let key: CryptoKey;
  try { key = await crypto.subtle.importKey('pkcs8', bytes, alg, false, ['sign']); } catch { throw new BankError('CLE'); }
  const iat = Math.floor(now / 1000) - 30, body = `${text({ typ: 'JWT', alg: 'RS256', kid: app })}.${text({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + 600 })}`;
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign(alg, key, new TextEncoder().encode(body))))}`;
}

/* ── Calls ── */
export class BankError extends Error { constructor(public code: string) { super(code); } }
/** The agreement is over: the bank has to be asked again. */
export const OVER = ['EXPIRED_SESSION', 'CLOSED_SESSION', 'REVOKED_SESSION', 'SESSION_DOES_NOT_EXIST', 'WRONG_SESSION_STATUS'];
const SAID: Record<string, string> = {
  CLE: 'Ce fichier n’est pas la clé attendue. Choisis le fichier .pem téléchargé chez Enable Banking.',
  INACTIVE: 'Ton application n’est pas encore active : relie d’abord ta banque chez Enable Banking (étape 3).',
  RETOUR: `L’adresse de retour manque dans ton application : ajoute ${RETURN_URL} chez Enable Banking (étape 2).`,
  REDIRECT_URI_NOT_ALLOWED: `L’adresse de retour manque dans ton application : ajoute ${RETURN_URL} chez Enable Banking.`,
  UNAUTHORIZED_ACCESS: 'Enable Banking ne reconnaît pas cette clé. Vérifie que l’application existe encore.',
  HTTP_401: 'Enable Banking ne reconnaît pas cette clé. Vérifie que l’application existe encore.', HTTP_403: 'Enable Banking refuse cette application. Vérifie qu’elle est active.',
  RESEAU: 'Enable Banking ne répond pas. Vérifie ta connexion, puis réessaie.',
  VIDE: 'Ta banque a dit oui, mais aucun compte courant n’est arrivé. Relie d’abord cette banque à ton application chez Enable Banking, puis recommence.', NO_ACCOUNTS_ADDED: 'Relie d’abord cette banque à ton application chez Enable Banking, puis recommence.',
  ADRESSE_COLLEE: 'Ce n’est pas la bonne adresse. Copie toute la ligne d’adresse de la page qui ne s’ouvre pas, elle commence par https://localhost.',
  AUTRE_DEMANDE: 'Cette adresse vient d’une autre demande. Recommence avec le lien ci-dessus.', REFUS: 'Ta banque n’a pas donné l’accord. Tu peux recommencer.',
  EXPIRED_AUTHORIZATION_CODE: 'Cette adresse n’est plus valable, elle ne sert que quelques minutes. Recommence.', WRONG_AUTHORIZATION_CODE: 'Cette adresse a déjà servi ou n’est plus valable. Recommence.',
  ASPSP_RATE_LIMIT_EXCEEDED: 'Ta banque limite le nombre de lectures par jour. L’appli réessaiera plus tard.', HTTP_429: 'Trop de lectures pour aujourd’hui. L’appli réessaiera plus tard.',
  ILLISIBLE: 'Une opération n’a pas pu être lue : rien n’a été ajouté.',
};
export const sayBank = (e: unknown) => { const c = e instanceof BankError ? e.code : typeof e === 'string' ? e : 'ERREUR'; return SAID[c] ?? (c.startsWith('ASPSP') ? 'Ta banque ne répond pas bien en ce moment. Réessaie plus tard.' : `La lecture n’a pas marché (${c}).`); };

async function ask<T>(action: string, more: object = {}, as?: { app: string; pem: string }): Promise<T> {
  const b = readLinks(), app = as?.app ?? b.app, pem = as?.pem ?? b.pem;
  if (!app || !pem) throw new BankError('CLE');
  const body = JSON.stringify({ action, pass: await makePass(app, pem), ...more });
  const d = await fetch('/api/banques', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then((r) => r.json(), () => { throw new BankError('RESEAU'); }) as T & { error?: string };
  if (d.error) throw new BankError(d.error);
  return d;
}
/** Kept only if Enable Banking knows it and the application is ready. */
export async function keepKey(app: string, pem: string) {
  const a = await ask<{ active: boolean; retour: boolean }>('appli', {}, { app, pem });
  if (!a.active) throw new BankError('INACTIVE');
  if (!a.retour) throw new BankError('RETOUR');
  saveLinks((b) => ({ ...b, app, pem }));
}
export const listBanks = () => ask<{ banques: Bank[] }>('banques').then((d) => d.banques);

/** Same words as in the statements, whose operations must be recognised. */
export const statementName = (n: string) => (/^Boursorama/i.test(n) ? 'Boursobank' : /^Caisse d.Epargne/i.test(n) ? 'Caisse d’Epargne' : n);
export const shownName = (n: string) => (/^Boursorama/i.test(n) ? 'BoursoBank' : n);
const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Every word typed starts a word of the name; the names that begin with the text come first. */
export function findBanks(all: Bank[], typed: string): Bank[] {
  const q = flat(typed), words = q.split(' ');
  if (!q) return [];
  const name = (b: Bank) => flat(`${shownName(b.name)} ${shownName(b.name) === b.name ? '' : b.name}`);
  return all.filter((b) => { const has = name(b).split(' '); return words.every((w) => has.some((h) => h.startsWith(w))) || name(b).replace(/ /g, '').startsWith(q.replace(/ /g, '')); })
    .sort((a, b) => Number(name(b).startsWith(q)) - Number(name(a).startsWith(q)) || a.name.localeCompare(b.name, 'fr'));
}

export async function askBank(bank: Bank) {
  // One hour less than the longest the bank allows: the clocks may differ a little.
  const state = crypto.randomUUID(), until = new Date(Date.now() + Math.min(bank.days, 180) * DAY_MS - 3_600_000).toISOString();
  const { url } = await ask<{ url: string }>('demander', { bank: bank.name, state, until });
  saveLinks((b) => ({ ...b, asking: { state, bank: bank.name, url } }));
}
/** The code in the pasted address, if it answers this very request. */
export function codeIn(pasted: string, state: string): string {
  let u: URL;
  try { u = new URL(pasted.trim()); } catch { throw new BankError('ADRESSE_COLLEE'); }
  if (!u.href.startsWith(RETURN_URL)) throw new BankError('ADRESSE_COLLEE');
  if (u.searchParams.get('state') !== state) throw new BankError('AUTRE_DEMANDE');
  if (u.searchParams.get('error')) throw new BankError('REFUS');
  const code = u.searchParams.get('code');
  if (!code) throw new BankError('ADRESSE_COLLEE');
  return code;
}
const codeOrRefusal = (pasted: string, state: string) => { try { return codeIn(pasted, state); } catch (e) { if (e instanceof BankError && e.code === 'REFUS') saveLinks((b) => ({ ...b, asking: undefined })); throw e; } };
export async function answerBank(pasted: string) {
  const a = readLinks().asking;
  if (!a) throw new BankError('AUTRE_DEMANDE');
  const d = await ask<{ session: string; until: string; comptes: (BankAccount & { type: string; currency: string })[] }>('valider', { code: codeOrRefusal(pasted, a.state) }).catch((e: unknown) => {
    // This request is used up: it has to start again from the search.
    if (e instanceof BankError && ['EXPIRED_AUTHORIZATION_CODE', 'WRONG_AUTHORIZATION_CODE', 'NO_ACCOUNTS_ADDED'].includes(e.code)) saveLinks((b) => ({ ...b, asking: undefined }));
    throw e;
  });
  // A savings account's transfers and interest are not a budget, and deferred card accounts are debited from the current one.
  const accounts = d.comptes.filter((c) => c.uid && c.type === 'CACC' && (c.currency === 'EUR' || c.currency === 'XXX')).map(({ uid: id, hash, end }) => ({ uid: id, hash, end }));
  if (!accounts.length) { await ask('couper', { session: d.session }).catch(() => {}); saveLinks((b) => ({ ...b, asking: undefined })); throw new BankError('VIDE'); }
  const before = readLinks().links.find((l) => l.name === a.bank);
  saveLinks((b) => ({ ...b, asking: undefined, links: [...b.links.filter((l) => l.name !== a.bank), { name: a.bank, session: d.session, until: d.until, accounts, seen: before?.seen ?? [], ...(before?.last ? { last: before.last } : {}) }] }));
  // The agreement it replaces.
  if (before) await ask('couper', { session: before.session }).catch(() => {});
}
/** Ends the agreement at the bank, then forgets it. Already over there: only forgotten. */
export async function cutBank(name: string) {
  const l = readLinks().links.find((x) => x.name === name);
  if (!l) return;
  try { await ask('couper', { session: l.session }); } catch (e) { if (!(e instanceof BankError) || !OVER.includes(e.code)) throw e; }
  saveLinks((b) => ({ ...b, links: b.links.filter((x) => x.name !== name) }));
}

/** Cuts every bank, then forgets the key. True when each bank confirmed: without its key, an agreement still has to be closed at Enable Banking. */
export async function dropKey(): Promise<boolean> {
  for (const l of readLinks().links) await cutBank(l.name).catch(() => {});
  const all = !readLinks().links.length;
  saveLinks(() => ({ on: false, links: [] }));
  return all;
}

/* ── Operations ── */
/** Booked euro operations as a statement gives them. A line not understood refuses the whole reading. */
export function toOps(read: Read[]): { op: StatementOp; ref: string }[] {
  return read.filter((r) => r.status === 'BOOK').map((r) => {
    const cents = /^-?\d+(\.\d+)?$/.test(r.amount) ? Math.round(Math.abs(Number(r.amount)) * 100) : NaN;
    if (!Number.isFinite(cents) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !['CRDT', 'DBIT'].includes(r.side) || r.currency !== 'EUR') throw new BankError('ILLISIBLE');
    const raw = r.text.join(' ').replace(/\s+/g, ' ').trim() || r.party || 'Opération sans nom', l = labelOf(raw);
    const kind = l.kind === 'autre' && /^(VIR|VIREMENT)\b/i.test(raw) ? 'virement' : l.kind;
    return { ref: r.ref, op: { date: r.date, raw, ...(r.party ? { detail: r.party } : {}), label: l.label, kind, amount: (r.side === 'DBIT' ? -cents : cents) / 100 } };
  }).filter((x) => x.op.amount !== 0);
}
const mark = (hash: string, x: { op: StatementOp; ref: string }) => `${x.op.date}|${hash.slice(0, 12)}|${x.ref || opKey(x.op)}`;
/** Leaves out what an earlier reading already gave, each one answering for one only. */
export function notSeen(hash: string, all: { op: StatementOp; ref: string }[], seen: string[]) {
  const left = [...seen];
  return all.filter((x) => { const i = left.indexOf(mark(hash, x)); if (i >= 0) left.splice(i, 1); return i < 0; }).map((x) => x.op);
}
/** Adds the operations the budget does not hold yet, by this way or from a statement. */
export function addOps(s: AppState, bank: string, ops: StatementOp[]): { state: AppState; added: number } {
  const name = statementName(bank), known = findKnown({ bank: name, file: 'lien', ops }, s.realOps ?? []), fresh = ops.filter((_, i) => !known[i]);
  const real: RealOp[] = fresh.map((op) => ({ id: uid(), date: op.date, label: op.label, raw: op.raw, amount: op.amount, category: proposeCategory(op, s.merchantRules), key: opKey(op), bank: name, file: 'lien' }));
  return { state: real.length ? { ...s, realOps: settleOwn([...(s.realOps ?? []), ...real]) } : s, added: real.length };
}
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type SetState = (fn: (p: AppState) => AppState) => void;
const reading = new Set<string>();
/** Reads one bank and adds what is new. What went wrong is kept with the bank, and nothing is added then. */
export async function readBank(name: string, state: () => AppState, set: SetState) {
  const l = readLinks().links.find((x) => x.name === name);
  if (!l || reading.has(name)) return;
  reading.add(name);
  const keep = (patch: Partial<BankLink>) => saveLinks((b) => ({ ...b, links: b.links.map((x) => (x.name === name && x.session === l.session ? { ...x, ...patch } : x)) }));
  try {
    const now = Date.now(), from = dayOf(Math.max(now - FIRST_DAYS * DAY_MS, l.last ? l.last.at - AGAIN_DAYS * DAY_MS : 0));
    const got: { hash: string; all: ReturnType<typeof toOps> }[] = [];
    for (const a of l.accounts) got.push({ hash: a.hash, all: toOps((await ask<{ operations: Read[] }>('operations', { uid: a.uid, from })).operations) });
    // Cut or turned off in the meantime.
    const b = readLinks();
    if (!b.on || !b.links.some((x) => x.name === name && x.session === l.session)) return;
    const ops = got.flatMap((g) => notSeen(g.hash, g.all, l.seen)).sort((x, y) => x.date.localeCompare(y.date));
    const { added } = addOps(state(), name, ops);
    if (added) set((p) => addOps(p, name, ops).state);
    keep({ seen: [...new Set([...l.seen.filter((m) => m.slice(0, 10) < from && m.slice(0, 10) >= dayOf(now - FIRST_DAYS * DAY_MS))]), ...got.flatMap((g) => g.all.map((x) => mark(g.hash, x)))], last: { at: now, added }, failed: undefined });
  } catch (e) { keep({ failed: { at: Date.now(), code: e instanceof BankError ? e.code : 'ERREUR' } }); } finally { reading.delete(name); }
}
/** Needs a new agreement: over, or about to be. */
export const daysLeft = (l: BankLink, now = Date.now()) => Math.floor((Date.parse(l.until) - now) / DAY_MS);
export const isOver = (l: BankLink, now = Date.now()) => Date.parse(l.until) <= now || OVER.includes(l.failed?.code ?? '');
/** When to read by itself: every 6 hours at most, whether the last try worked or not. */
export const isDue = (l: BankLink, now = Date.now()) => !isOver(l, now) && now - Math.max(l.last?.at ?? 0, l.failed?.at ?? 0) >= EVERY_MS;

/** While the app is open and unlocked: at the opening, then looked at every 10 minutes. */
export function useBankSync(state: AppState, set: SetState, ready: boolean) {
  const now = useRef({ state, set });
  now.current = { state, set };
  useEffect(() => {
    if (!ready || !linksPossible()) return;
    const go = async () => { const b = readLinks(); if (b.on) for (const l of b.links) if (isDue(l)) await readBank(l.name, () => now.current.state, (fn) => now.current.set(fn)); };
    const first = window.setTimeout(() => void go(), 1500), timer = window.setInterval(() => void go(), 600_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [ready]);
}
