import type { BrokerOrder } from '@/types';
import type { DailyCloses } from '@/dailyPerformance';
import { readKept, writeKept, type KeptSeries } from '@/keptCloses';

/** Tickers of the lines bought or sold (cash moves left out, and the insurer's funds without an ISIN, never listed), in capitals. */
export const tickersOf = (orders: BrokerOrder[]) => [...new Set(orders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA' && !/^UC-/i.test(o.ticker)).map((o) => o.ticker.toUpperCase()))];

/** Years of history to ask for: back to the first order (5 years at least, Yahoo's daily closes over 10 at most). */
export function closesRange(orders: BrokerOrder[], today = new Date()): '5y' | '10y' {
  const first = orders.reduce((m, o) => (o.date < m ? o.date : m), '9999');
  const five = new Date(today); five.setFullYear(five.getFullYear() - 5); five.setDate(five.getDate() + 7);
  return first < five.toISOString().slice(0, 10) ? '10y' : '5y';
}

type Range = '5y' | '10y';
type Closes = Map<string, DailyCloses>;
/** Prices read less than 15 minutes ago are not asked again. */
const FRESH = 15 * 60 * 1000;
let kept: Map<string, KeptSeries> | null = null, loading: Promise<Map<string, KeptSeries>> | null = null;
const load = () => (loading ??= readKept().then((m) => (kept = m)));
const pending = new Map<string, Promise<void>>();
let saving = 0;

interface Ask { ticker: string; eur: boolean; key: string }
/** What is asked of the server: each line in euros at the rate of its day, an index in its own currency. */
function asksOf(lines: string[], index: string | null, range: Range): Ask[] {
  const eur = [...new Set(lines.map((t) => t.toUpperCase()))], own = index?.toUpperCase();
  return [...eur.map((t) => ({ ticker: t, eur: true })), ...(own && !eur.includes(own) ? [{ ticker: own, eur: false }] : [])]
    .map((a) => ({ ...a, key: `${range}|${a.eur ? 'eur' : 'own'}|${a.ticker}` }));
}

async function read(asks: Ask[], range: Range): Promise<void> {
  const resp = await fetch('/api/benchmark-history', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ presets: [], tickers: asks.map((a) => a.ticker), inEur: asks.filter((a) => a.eur).map((a) => a.ticker), range, interval: '1d' }),
  });
  const j = await resp.json();
  if (!Array.isArray(j?.benchmarks)) throw new Error(j?.error ?? 'réponse inattendue');
  const rows = j.benchmarks as { date: string; [k: string]: string | number | null }[], at = Date.now();
  const errors = (j.errors ?? {}) as Record<string, string>;
  let failed = 0;
  for (const a of asks) {
    const s: KeptSeries = { at, d: [], c: [] };
    for (const r of rows) { const v = r[a.ticker]; if (typeof v === 'number') { s.d.push(Math.round(Date.parse(`${String(r.date).slice(0, 10)}T00:00:00Z`) / 864e5)); s.c.push(v); } }
    const why = errors[a.ticker], before = kept!.get(a.key);
    if (s.d.length) kept!.set(a.key, s);
    // No answer this time: the last prices stay, and it will be asked again. « Unknown » is an answer, kept as such.
    else if (why && !/HTTP 404|no data|no valid|inconnue/.test(why)) failed++;
    else kept!.set(a.key, before ? { ...before, at } : s);
  }
  if (failed === asks.length) throw new Error(Object.values(errors)[0]);
  window.clearTimeout(saving);
  saving = window.setTimeout(() => void writeKept(kept!), 1000);
}

const isOld = (a: Ask) => Date.now() - (kept!.get(a.key)?.at ?? 0) > FRESH;
/** Reads what is missing or old, once even when several cards ask for the same titles. */
async function refresh(asks: Ask[], range: Range): Promise<void> {
  const old = asks.filter(isOld), alone = old.filter((a) => !pending.has(a.key));
  if (alone.length) {
    const p = read(alone, range).finally(() => alone.forEach((a) => pending.delete(a.key)));
    alone.forEach((a) => pending.set(a.key, p));
  }
  await Promise.all(new Set(old.map((a) => pending.get(a.key))));
}

/** Titles without any price are left out: they are then counted at their last purchase price. */
const closesOf = (asks: Ask[]): Closes => new Map(asks.flatMap((a) => {
  const s = kept!.get(a.key);
  return s?.d.length ? [[a.ticker, new Map(s.d.map((d, i) => [new Date(d * 864e5).toISOString().slice(0, 10), s.c[i]]))] as [string, DailyCloses]] : [];
}));
const known = (asks: Ask[]) => asks.every((a) => kept!.has(a.key));

/** Daily closes of the lines and of an index, up to date (or the last ones known when Yahoo does not answer). */
export async function fetchLineCloses(lines: string[], index: string | null, range: Range): Promise<Closes> {
  const asks = asksOf(lines, index, range);
  await load();
  try { await refresh(asks, range); } catch (e) { if (!known(asks)) throw e; }
  return closesOf(asks);
}

/** `old`: the day of the prices shown (ISO) while they are not today's; `failed`: they could not be read again. */
export interface ClosesInfo { old: string | null; failed: boolean }
export const dayOf = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function infoOf(asks: Ask[], failed: boolean): ClosesInfo {
  const day = dayOf(Math.min(...asks.map((a) => kept!.get(a.key)?.at ?? Date.now())));
  return { old: day < dayOf(Date.now()) ? day : null, failed };
}

/** The last closes known at once, then the new ones when they are read. Returns what stops it. */
export function watchLineCloses(lines: string[], index: string | null, range: Range, to: { got: (c: Closes, info: ClosesInfo) => void; failed: (e: unknown) => void }): () => void {
  const asks = asksOf(lines, index, range);
  let live = true;
  void (async () => {
    await load();
    const shown = known(asks), late = asks.some(isOld);
    if (!live) return;
    if (shown) to.got(closesOf(asks), infoOf(asks, false));
    if (!late && shown) return;
    try {
      await refresh(asks, range);
      if (live) to.got(closesOf(asks), infoOf(asks, known(asks) && asks.some(isOld)));
    } catch (e) {
      if (live) { if (shown) to.got(closesOf(asks), infoOf(asks, true)); else to.failed(e); }
    }
  })();
  return () => { live = false; };
}
