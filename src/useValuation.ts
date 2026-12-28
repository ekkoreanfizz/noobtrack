import { said } from '@/said';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { nextTry } from '@/again';
import { store } from '@/store';
import { readPart, writePart } from '@/keptCloses';
import { dayOf, type ClosesInfo } from '@/lineCloses';
import { fetchCandles, toCandles, toColumns, type Candle, type Columns } from '@/priceStats';
import { marksOf, positionOf, usualPer, type Mark, type PeerPer, type Position, type ValuationData } from '@/valuation';

/** Figures per share of a title (`/api/valorisation`), kept 7 days on this computer: accounts come out every three months at most. */
const KEY = 'noobtrack-valorisation', MAX_AGE = 7 * 864e5, PARTIAL_AGE = 36e5;
type Account = { at: number; data: ValuationData };
type Kept = Record<string, Account>;
const kept = (): Kept => { try { return JSON.parse(store.getItem(KEY) ?? '{}') as Kept; } catch { return {}; } };
/** The last accounts known, else those read before its ISIN was found. */
const lastAccounts = (symbol: string, isin?: string): Account | undefined => { const all = kept(); return all[`${symbol}|${isin ?? ''}`] ?? Object.entries(all).filter(([id]) => id.startsWith(`${symbol}|`)).map(([, x]) => x).sort((x, y) => y.at - x.at)[0]; };
const post = async <T,>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
};
async function readValuation(symbol: string, isin?: string): Promise<Account> {
  // With an ISIN there is one source more: an answer read without it is read again. So is one that lacks a source.
  const id = `${symbol}|${isin ?? ''}`, hit = kept()[id];
  if (hit && Date.now() - hit.at < (hit.data.partial ? PARTIAL_AGE : MAX_AGE)) return hit;
  try {
    const got = { at: Date.now(), data: await post<ValuationData>('/api/valorisation', { symbol, isin }) };
    const all = Object.fromEntries(Object.entries({ ...kept(), [id]: got }).filter(([, v]) => Date.now() - v.at < 30 * 864e5));
    try { store.setItem(KEY, JSON.stringify(all)); } catch { /* full */ }
    return got;
  } catch (e) { const last = lastAccounts(symbol, isin); if (last) return last; throw e; }
}
async function readDaily(symbol: string): Promise<{ currency: string | null; points: Candle[] }> {
  const x = (await fetchCandles([symbol], undefined, 'jours'))[symbol];
  if (!x || !('points' in x) || !x.points.length) throw new Error('cours introuvables');
  return x;
}
type Div = { date: string; amount: number };
/** Null when they could not be read. */
const readDividends = (symbol: string): Promise<Div[] | null> => post<{ results?: Record<string, { dividends?: Div[]; error?: string }> }>('/api/dividends', { tickers: [symbol], from: `${new Date().getFullYear() - 12}-01-01` })
  .then((j) => { const x = j.results?.[symbol]; return x?.error ? null : x?.dividends ?? []; }).catch(() => null);

export interface Valuation {
  fund?: boolean; status: 'loading' | 'error' | 'none' | 'ok'; reason?: string; at?: number;
  data: ValuationData; daily: Candle[]; divs: Div[]; marks: Mark[];
  /** From the marks counted at the start (what the user switches stays in the tab). */
  position: Position | null; ccy: string;
  /** Closes of a former day, shown until the new ones are read. */
  closes?: ClosesInfo;
  /** A reading is under way, or will start again by itself. */
  reading?: boolean;
  /** Dividends not read this time. */
  missing?: boolean;
}
const EMPTY: Valuation = { status: 'loading', data: {}, daily: [], divs: [], marks: [], position: null, ccy: 'EUR' };

function priceOf({ at, data }: Account, currency: string | null, points: Candle[], divs: Div[]): Valuation {
  const ccy = currency ?? data.currency ?? 'EUR', base = { at, data, daily: points, divs, ccy };
  if (!data.years?.length || data.currency !== currency) return { ...EMPTY, ...base, status: 'none', reason: data.reason ?? 'Les comptes et le cours ne sont pas dans la même monnaie.' };
  const marks = marksOf(data, points, divs);
  return { ...base, status: 'ok', marks, position: positionOf(points.at(-1)!.close, marks.filter((m) => m.on)) };
}

/* The last closes and dividends of a sheet, kept encrypted on this computer (`keptCloses.ts`); its accounts are kept above. */
interface Part { cols: Columns; divs: Div[] }
const partOf = (symbol: string) => `prix|${symbol}`;
async function keptPrice(symbol: string, isin?: string): Promise<Valuation | null> {
  const acc = lastAccounts(symbol, isin), part = acc ? await readPart<Part>(partOf(symbol)) : null;
  if (!acc || !part?.value.cols.d.length) return null;
  const v = priceOf(acc, part.value.cols.ccy, toCandles(part.value.cols), part.value.divs), day = dayOf(part.at);
  return v.status === 'ok' ? { ...v, closes: { old: day < dayOf(Date.now()) ? day : null, failed: false } } : null;
}
/** Candles already kept: a sheet opened again within the half hour does not write them twice. */
const written = new Map<string, Candle[]>();
function keep(symbol: string, currency: string | null, v: Valuation) {
  if (v.status !== 'ok' || v.missing || written.get(symbol) === v.daily) return;
  written.set(symbol, v.daily);
  void writePart(partOf(symbol), { cols: toColumns(currency, v.daily), divs: v.divs } satisfies Part);
}

/** Reads a title once: its accounts, its closes and its dividends, then where the price stands. Without its dividends, one mark less. */
export async function readPrice(symbol: string, isin?: string): Promise<Valuation> {
  const [acc, { currency, points }, divs] = await Promise.all([readValuation(symbol, isin), readDaily(symbol), readDividends(symbol)]);
  return { ...priceOf(acc, currency, points, divs ?? (await readPart<Part>(partOf(symbol)))?.value.divs ?? []), ...(divs ? {} : { missing: true }) };
}

/** Is the share dear or not? The last reading at once, then the new one, tried again by itself. `wait`: its ISIN is still looked for. */
export function useValuation(symbol: string, isin: string | undefined, wait: boolean, fund: boolean): Valuation & { reload: () => void } {
  const [{ of, v }, setV] = useState<{ of: string; v: Valuation }>({ of: symbol, v: EMPTY }), [asked, setAsked] = useState(0);
  useEffect(() => {
    const show = (x: Valuation) => setV({ of: symbol, v: x });
    if (fund) { show({ ...EMPTY, status: 'none', fund: true, reason: 'C’est un fonds (ETF) : il n’a pas de bénéfice à lui, donc pas de prix habituel à calculer.' }); return; }
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    setV((x) => (x.of === symbol && x.v.status === 'ok' ? x : { of: symbol, v: EMPTY }));
    const read = async (n: number, before: Valuation | null) => {
      const later = nextTry(n), again = () => { if (later) timer = setTimeout(() => void read(n + 1, before), later); };
      try {
        const x = await readPrice(symbol, isin);
        if (!live) return;
        keep(symbol, x.data.currency ?? null, x);
        show(x);
        if (x.missing) again();
      } catch (e) {
        if (!live) return;
        show(before ? { ...before, closes: { old: before.closes?.old ?? null, failed: true }, reading: !!later } : { ...EMPTY, status: 'error', reason: said(e), reading: !!later });
        again();
      }
    };
    void keptPrice(symbol, isin).then((before) => {
      if (!live) return;
      if (before) show({ ...before, reading: true });
      if (!wait) void read(0, before);
    });
    return () => { live = false; clearTimeout(timer); };
  }, [symbol, isin, wait, fund, asked]);
  const reload = useCallback(() => setAsked((n) => n + 1), []);
  return useMemo(() => ({ ...(of === symbol ? v : EMPTY), reload }), [of, v, symbol, reload]);
}

/** Usual PER of the title's competitors, one after the other (each needs its ten years), once the tab is open. */
export function usePeerPers(symbol: string, chosen: { ticker: string; name: string }[], ready: boolean): PeerPer[] {
  const [out, setOut] = useState<PeerPer[]>([]), sig = useMemo(() => JSON.stringify(chosen.map(({ ticker, name }) => ({ ticker, name }))), [chosen]);
  useEffect(() => {
    if (!ready) return;
    let live = true; setOut([]);
    void (async () => {
      const mine = JSON.parse(sig) as { ticker: string; name: string }[];
      const list = mine.length ? mine : (await post<{ peers?: { ticker: string; name: string }[] }>('/api/concurrents', { symbol }).catch(() => ({ peers: [] }))).peers ?? [];
      const found: PeerPer[] = [];
      for (const p of list.slice(0, 5)) {
        if (!live) return;
        try { const [a, b] = await Promise.all([readValuation(p.ticker), readDaily(p.ticker)]), per = a.data.years?.length && a.data.currency === b.currency ? usualPer(a.data, b.points) : null; if (per) found.push({ name: p.name, per }); } catch { /* not read: left out */ }
      }
      if (live) setOut(found);
    })();
    return () => { live = false; };
  }, [symbol, sig, ready]);
  return out;
}

/** What the American state pays over 10 years, in % (Yahoo « ^TNX »). */
export function useStateRate(): number | null {
  const [r, setR] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetchCandles(['^TNX']).then((x) => { const t = x['^TNX']; if (live && t && 'points' in t) setR(t.points.at(-1)?.close ?? null); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return r;
}
