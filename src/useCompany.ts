import { store } from '@/store';
import { useEffect, useState } from 'react';
import type { CompanyData } from '@/company';

/** Annual figures of a company by ISIN, kept 30 days on this computer (`noobtrack-entreprise`): reports come out once a year. */
const KEY = 'noobtrack-entreprise';
const MAX_AGE = 30 * 864e5;
type Store = Record<string, { at: number; data: CompanyData }>;
const read = (): Store => { try { return JSON.parse(store.getItem(KEY) ?? '{}') as Store; } catch { return {}; } };

/* The browser keeps 6 calls open at most: ten companies read at once held back the prices, so the chart. Two at a time, the last asked first. */
const waiting: (() => void)[] = [];
let running = 0;
const next = () => { while (running < 2 && waiting.length) { running++; waiting.pop()!(); } };
const inTurn = (f: () => Promise<Response>) => new Promise<Response>((ok, no) => { waiting.push(() => { f().then(ok, no).finally(() => { running--; next(); }); }); next(); });

export function useCompany(isin: string | undefined): { data: CompanyData | null; error: string | null; loading: boolean; at: number | null; reload: () => void } {
  const [state, setState] = useState<{ data: CompanyData | null; error: string | null; loading: boolean; at: number | null }>({ data: null, error: null, loading: !!isin, at: null });
  const [force, setForce] = useState(0);
  useEffect(() => {
    if (!isin) { setState({ data: null, error: null, loading: false, at: null }); return; }
    const hit = read()[isin];
    // Answers read before 1.9.17 do not say which report a profit per share comes from: read again.
    const old = hit?.data.years?.some((y) => y.eps !== undefined && !y.epsFrom);
    if (hit && !old && !force && Date.now() - hit.at < MAX_AGE) { setState({ data: hit.data, error: null, loading: false, at: hit.at }); return; }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    inTurn(() => fetch('/api/entreprise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isin }) }))
      .then(async (r) => { const j = await r.json() as CompanyData & { error?: string }; if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`); return j; })
      .then((data) => {
        if (!live) return;
        const at = Date.now();
        // Only a real answer is kept (a network failure is tried again next time).
        try { const all = read(); all[isin] = { at, data }; store.setItem(KEY, JSON.stringify(all)); } catch { /* full */ }
        setState({ data, error: null, loading: false, at });
      })
      .catch((e: unknown) => live && setState({ data: hit?.data ?? null, error: e instanceof Error ? e.message : 'réseau indisponible', loading: false, at: hit?.at ?? null }));
    return () => { live = false; };
  }, [isin, force]);
  return { ...state, reload: () => setForce((f) => f + 1) };
}
