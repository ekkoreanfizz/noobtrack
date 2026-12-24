import { useEffect, useMemo, useState } from 'react';
import { store } from '@/store';
import { fetchCandles, type Candle } from '@/priceStats';
import { marksOf, positionOf, usualPer, type Mark, type PeerPer, type Position, type ValuationData } from '@/valuation';

/** Figures per share of a title (`/api/valorisation`), kept 7 days on this computer: accounts come out every three months at most. */
const KEY = 'noobtrack-valorisation', MAX_AGE = 7 * 864e5;
type Kept = Record<string, { at: number; data: ValuationData }>;
const kept = (): Kept => { try { return JSON.parse(store.getItem(KEY) ?? '{}') as Kept; } catch { return {}; } };
const post = async <T,>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
};
async function readValuation(symbol: string, isin?: string): Promise<{ at: number; data: ValuationData }> {
  // With an ISIN there is one source more: an answer read without it is read again.
  const id = `${symbol}|${isin ?? ''}`, hit = kept()[id];
  if (hit && Date.now() - hit.at < MAX_AGE) return hit;
  try {
    const got = { at: Date.now(), data: await post<ValuationData>('/api/valorisation', { symbol, isin }) };
    const all = Object.fromEntries(Object.entries({ ...kept(), [id]: got }).filter(([, v]) => Date.now() - v.at < 30 * 864e5));
    try { store.setItem(KEY, JSON.stringify(all)); } catch { /* full */ }
    return got;
  } catch (e) { if (hit) return hit; throw e; }
}
async function readDaily(symbol: string): Promise<{ currency: string | null; points: Candle[] }> {
  const x = (await fetchCandles([symbol], undefined, 'jours'))[symbol];
  if (!x || !('points' in x) || !x.points.length) throw new Error('cours introuvables');
  return x;
}
type Div = { date: string; amount: number };
const readDividends = (symbol: string) => post<{ results?: Record<string, { dividends?: Div[] }> }>('/api/dividends', { tickers: [symbol], from: `${new Date().getFullYear() - 12}-01-01` }).then((j) => j.results?.[symbol]?.dividends ?? []);

export interface Valuation {
  fund?: boolean; status: 'loading' | 'error' | 'none' | 'ok'; reason?: string; at?: number;
  data: ValuationData; daily: Candle[]; divs: Div[]; marks: Mark[];
  /** From the marks counted at the start (what the user switches stays in the tab). */
  position: Position | null; ccy: string;
}
const EMPTY: Valuation = { status: 'loading', data: {}, daily: [], divs: [], marks: [], position: null, ccy: 'EUR' };

/** Reads a title once: its accounts, its closes and its dividends, then where the price stands. */
export async function readPrice(symbol: string, isin?: string): Promise<Valuation> {
  const [{ at, data }, { currency, points }, divs] = await Promise.all([readValuation(symbol, isin), readDaily(symbol), readDividends(symbol)]);
  const ccy = currency ?? data.currency ?? 'EUR', base = { at, data, daily: points, divs, ccy };
  if (!data.years?.length || data.currency !== currency) return { ...EMPTY, ...base, status: 'none', reason: data.reason ?? 'Les comptes et le cours ne sont pas dans la même monnaie.' };
  const marks = marksOf(data, points, divs);
  return { ...base, status: 'ok', marks, position: positionOf(points.at(-1)!.close, marks.filter((m) => m.on)) };
}

/** Is the share dear or not? `wait`: its ISIN is still looked for. */
export function useValuation(symbol: string, isin: string | undefined, wait: boolean, fund: boolean): Valuation {
  const [v, setV] = useState<Valuation>(EMPTY);
  useEffect(() => {
    if (fund) { setV({ ...EMPTY, status: 'none', fund: true, reason: 'C’est un fonds (ETF) : il n’a pas de bénéfice à lui, donc pas de prix habituel à calculer.' }); return; }
    setV(EMPTY);
    if (wait) return;
    let live = true;
    readPrice(symbol, isin).then((x) => { if (live) setV(x); }).catch((e: unknown) => { if (live) setV({ ...EMPTY, status: 'error', reason: e instanceof Error ? e.message : 'réseau indisponible' }); });
    return () => { live = false; };
  }, [symbol, isin, wait, fund]);
  return v;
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
