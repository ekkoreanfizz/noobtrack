import { store } from '@/store';
import { useEffect, useState } from 'react';
import type { AppState } from '@/types';
import { isManual } from '@/insurerQuotes';

/**
 * ISIN codes found by the app (`/api/isin`: ESMA register, confirmed by Yahoo), kept on this computer.
 * A title without a confirmed code is tried again after 30 days; a network failure, at the next launch.
 */
const KEY = 'noobtrack-isin';
const RETRY = 30 * 864e5;
type Store = Record<string, { isin: string | null; at: number }>;
const read = (): Store => { try { return JSON.parse(store.getItem(KEY) ?? '{}') as Store; } catch { return {}; } };
/** Still valid answer for a ticker: the code, null (looked for, not found), or undefined (to look for). */
export const knownIsin = (store: Store, symbol: string, now = Date.now()): string | null | undefined => {
  const hit = store[symbol.toUpperCase()];
  return !hit ? undefined : hit.isin ?? (now - hit.at < RETRY ? null : undefined);
};

const running = new Map<string, Promise<string | null | undefined>>();
let queue: Promise<unknown> = Promise.resolve();
/** The code of a ticker; undefined when it could not be read. Requests wait for each other, the register is slow. */
export function lookUp(symbol: string): Promise<string | null | undefined> {
  const s = symbol.toUpperCase();
  const known = knownIsin(read(), s);
  if (known !== undefined) return Promise.resolve(known);
  const busy = running.get(s);
  if (busy) return busy;
  const p = queue.then(async () => {
    const r = await fetch('/api/isin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: [s] }) });
    const x = r.ok ? ((await r.json()) as { results?: Record<string, { isin?: string | null; error?: string }> }).results?.[s] : undefined;
    if (!x || x.error || x.isin === undefined) return undefined;
    try { store.setItem(KEY, JSON.stringify({ ...read(), [s]: { isin: x.isin, at: Date.now() } })); } catch { /* full */ }
    return x.isin;
  }).catch(() => undefined);
  queue = p;
  running.set(s, p);
  // An answer is in the store; a failure is not tried again before the next launch.
  void p.then((v) => { if (v !== undefined) running.delete(s); });
  return p;
}

/** Codes of these tickers, filled in as they are found. */
export function useIsins(symbols: string[]): Record<string, string | undefined> {
  const [found, setFound] = useState<Record<string, string | undefined>>({});
  const sig = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    let live = true;
    for (const s of sig ? sig.split(',') : []) void lookUp(s).then((isin) => { if (live && isin) setFound((f) => (f[s] === isin ? f : { ...f, [s]: isin })); });
    return () => { live = false; };
  }, [sig]);
  return found;
}

/** The code of one title: the one already known, else the one found. `searching` while it is looked for. */
export function useIsin(symbol: string, known?: string): { isin: string | undefined; searching: boolean } {
  const [r, setR] = useState<{ symbol: string; isin?: string } | null>(null);
  useEffect(() => {
    if (known) return;
    let live = true;
    void lookUp(symbol).then((isin) => live && setR({ symbol, isin: isin ?? undefined }));
    return () => { live = false; };
  }, [symbol, known]);
  const mine = r?.symbol === symbol ? r : null;
  return { isin: known ?? mine?.isin, searching: !known && !mine };
}

/** Lines entered without an ISIN: filled as soon as it is found, never overwritten. Insurers' supports are left alone. */
export function useFillIsins(state: AppState, set: (fn: (p: AppState) => AppState) => void, enabled: boolean) {
  const empty = (s: AppState, h: AppState['holdings'][number]) => !h.isin && /^[A-Z0-9-]{1,12}\.[A-Z]{1,3}$/i.test(h.ticker) && !isManual(s, h);
  const found = useIsins(enabled ? state.holdings.filter((h) => empty(state, h)).map((h) => h.ticker) : []);
  useEffect(() => {
    if (!enabled || !Object.keys(found).length) return;
    set((p) => (p.holdings.some((h) => empty(p, h) && found[h.ticker]) ? { ...p, holdings: p.holdings.map((h) => (empty(p, h) && found[h.ticker] ? { ...h, isin: found[h.ticker] } : h)) } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, enabled]);
}
