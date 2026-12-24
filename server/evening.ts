import fs from 'node:fs';
import path from 'node:path';
import { reachedOn } from '../src/titleChart/reached';
import { handlePriceHistory } from './priceHistory';
import { handleStockQuotes } from './stockQuotes';

/**
 * « Le soir, même appli fermée »: Windows starts `Noobtrack.exe --veille` once a day. It cannot open the encrypted data;
 * it only reads donnees/veille.json, written by the app when the person turns this on: names of titles, price alerts,
 * no amount and no quantity.
 */
export interface EveningPlan {
  alerts: { symbol: string; name: string; v: number; up: boolean; d: string }[];
  /** Lines watched for a big move, and the % that counts as one (0: off). */
  lines: { symbol: string; name: string }[]; move: number;
  /** The .exe the Windows task starts. */
  exe?: string;
  /** Already told: key → day. */
  told: Record<string, string>;
}
const SYMBOL = /^[A-Za-z0-9.^=-]{1,24}$/;
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\p{Cc}/gu, ' ').slice(0, 80) : '');

/** What the app sent, cleaned; null when it is not a plan. */
export function cleanPlan(v: unknown): Omit<EveningPlan, 'told' | 'exe'> | null {
  const p = v as Partial<EveningPlan> | null;
  if (!p || !Array.isArray(p.alerts) || !Array.isArray(p.lines)) return null;
  const named = (x: { symbol?: unknown; name?: unknown }) => typeof x?.symbol === 'string' && SYMBOL.test(x.symbol);
  return {
    alerts: p.alerts.filter((a) => named(a) && typeof a.v === 'number' && a.v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(a.d)).slice(0, 100).map((a) => ({ symbol: a.symbol, name: text(a.name) || a.symbol, v: a.v, up: !!a.up, d: a.d })),
    lines: p.lines.filter(named).slice(0, 100).map((l) => ({ symbol: l.symbol, name: text(l.name) || l.symbol })),
    move: typeof p.move === 'number' && p.move >= 1 && p.move <= 50 ? p.move : 0,
  };
}
const file = (dir: string) => path.join(dir, 'veille.json');
export function readPlan(dir: string): EveningPlan | null {
  try { const raw = JSON.parse(fs.readFileSync(file(dir), 'utf8')), p = cleanPlan(raw); return p && { ...p, exe: typeof raw.exe === 'string' ? raw.exe : undefined, told: raw.told && typeof raw.told === 'object' ? raw.told : {} }; } catch { return null; }
}
export function writePlan(dir: string, p: EveningPlan) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${file(dir)}.tmp`, JSON.stringify(p));
  fs.renameSync(`${file(dir)}.tmp`, file(dir));
}
export const dropPlan = (dir: string) => fs.rmSync(file(dir), { force: true });

export interface Message { key: string; title: string; text: string }
type Day = { date: string; close: number; high: number; low: number };
const price = (v: number, currency: string | null) => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}\u00a0${currency === 'USD' ? '$' : currency === 'EUR' || !currency ? '€' : currency}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** What is worth telling today, and has not been told: alerts reached in the last 4 days (a week-end, a PC turned off), big moves of the day. */
export function messagesOf(p: EveningPlan, days: Record<string, { currency: string | null; points: Day[] } | undefined>, moves: Record<string, number | undefined>, today = new Date()): Message[] {
  const out: Message[] = [], day = isoDay(today), from = isoDay(new Date(today.getTime() - 4 * 864e5));
  for (const a of p.alerts) {
    const h = days[a.symbol], on = h && reachedOn(a, h.points), key = `${a.symbol}|${a.v}|${a.up}|${a.d}`;
    if (!h || !on || on < from || p.told[key]) continue;
    out.push({ key, title: `${a.name} a atteint ton alerte à ${price(a.v, h.currency)}`, text: `Dernier cours : ${price(h.points[h.points.length - 1].close, h.currency)}` });
  }
  if (p.move) for (const l of p.lines) {
    const pct = moves[l.symbol], key = `${l.symbol}|bouge|${day}`;
    if (typeof pct !== 'number' || Math.abs(pct) < p.move || p.told[key]) continue;
    out.push({ key, title: `${l.name} ${pct > 0 ? 'gagne' : 'perd'} ${Math.abs(pct).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0% aujourd’hui`, text: 'Le détail est dans Marché du jour.' });
  }
  return out;
}

/** One check: reads the prices, tells what is new, remembers it. */
export async function eveningCheck(dir: string, tell: (m: Message) => Promise<unknown>, log: (m: string) => void, today = new Date()): Promise<Message[]> {
  const p = readPlan(dir);
  if (!p) { log('veille : rien à surveiller'); return []; }
  const symbols = [...new Set(p.alerts.map((a) => a.symbol))], lines = p.move ? [...new Set(p.lines.map((l) => l.symbol))] : [];
  type Read = Record<string, { currency: string | null; points: Day[] } | { error: string }>;
  const read = async (list: string[]) => (list.length ? ((await handlePriceHistory({ tickers: list, range: 'jours' })).json as { results?: Read }).results ?? {} : {});
  const unread = (r: Read) => symbols.filter((x) => !r[x] || !('points' in r[x]));
  let days: Read = await read(symbols);
  // The network can take a moment when the PC has just been turned on: two more tries for what was not read.
  for (const s of [20, 60]) if (unread(days).length) { await new Promise((ok) => { setTimeout(ok, s * 1000); }); days = { ...days, ...await read(unread(days)) }; }
  const moves: Record<string, number> = {};
  if (lines.length) {
    const { quotes } = (await handleStockQuotes({ nativeTickers: lines })).json as { quotes?: { ticker?: string | null; changePercent?: number | null; marketTime?: string | null }[] };
    for (const q of quotes ?? []) if (q.ticker && typeof q.changePercent === 'number' && q.marketTime && isoDay(new Date(q.marketTime)) === isoDay(today)) moves[q.ticker] = q.changePercent;
  }
  const list = messagesOf(p, Object.fromEntries(Object.entries(days).filter(([, h]) => 'points' in h)) as never, moves, today);
  // At most three notifications: the rest in one.
  const shown = list.length <= 3 ? list : [...list.slice(0, 2), { key: '', title: `Et ${list.length - 2} autres alertes`, text: list.slice(2).map((m) => m.title).join(' · ').slice(0, 200) }];
  for (const m of shown) await tell(m);
  const old = isoDay(new Date(today.getTime() - 60 * 864e5));
  if (list.length) writePlan(dir, { ...p, told: { ...Object.fromEntries(Object.entries(p.told).filter(([, d]) => d >= old)), ...Object.fromEntries(list.map((m) => [m.key, isoDay(today)])) } });
  const until = Object.values(days).flatMap((h) => ('points' in h ? [h.points[h.points.length - 1].date] : [])).sort()[0];
  log(`veille : ${symbols.length} titres avec alerte et ${lines.length} lignes, ${unread(days).length} sans cours${unread(days).slice(0, 1).map((x) => ` (${(days[x] as { error?: string } | undefined)?.error ?? 'pas de réponse'})`).join('')}, ${list.length} notification(s)${until ? `, cours du ${until}` : ''}`);
  return list;
}
