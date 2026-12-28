import { said } from '@/said';
import { nextTry } from '@/again';
import { store } from '@/store';
import { useEffect, useState } from 'react';
import type { CompanyData } from '@/company';

/** Annual figures of a company by ISIN, kept 30 days on this computer (`noobtrack-entreprise`): reports come out once a year. */
const KEY = 'noobtrack-entreprise';
const MAX_AGE = 30 * 864e5;
/** Raised when the reading of the reports changes, so that kept answers are read again (2: the whole debt). */
const READING = 2;
type Store = Record<string, { at: number; v?: number; data: CompanyData }>;
const read = (): Store => { try { return JSON.parse(store.getItem(KEY) ?? '{}') as Store; } catch { return {}; } };

/* The browser keeps 6 calls open at most: ten companies read at once held back the prices, so the chart. Two at a time, the last asked first. */
const waiting: (() => void)[] = [];
let running = 0;
const next = () => { while (running < 2 && waiting.length) { running++; waiting.pop()!(); } };
const inTurn = (f: () => Promise<Response>) => new Promise<Response>((ok, no) => { waiting.push(() => { f().then(ok, no).finally(() => { running--; next(); }); }); next(); });

/** `again`: tries again by itself after a failure (the open sheet, not the many cards of a list). */
export function useCompany(isin: string | undefined, again = false): { data: CompanyData | null; error: string | null; loading: boolean; at: number | null; reload: () => void } {
  const [state, setState] = useState<{ data: CompanyData | null; error: string | null; loading: boolean; at: number | null }>({ data: null, error: null, loading: !!isin, at: null });
  const [force, setForce] = useState(0);
  useEffect(() => {
    if (!isin) { setState({ data: null, error: null, loading: false, at: null }); return; }
    const hit = read()[isin];
    const old = hit?.v !== READING;
    if (hit && !old && !force && Date.now() - hit.at < MAX_AGE) { setState({ data: hit.data, error: null, loading: false, at: hit.at }); return; }
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    // The last known figures stay on screen while they are read again.
    setState({ data: hit?.data ?? null, at: hit?.at ?? null, loading: true, error: null });
    const ask = (n: number): void => void inTurn(() => fetch('/api/entreprise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isin }) }))
      .then(async (r) => { const j = await r.json() as CompanyData & { error?: string }; if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`); return j; })
      .then((data) => {
        if (!live) return;
        const at = Date.now();
        // A report did not answer: shown, or the full figures kept before; read again next time.
        if (data.partial) { setState(hit?.data.years?.length ? { data: hit.data, error: null, loading: false, at: hit.at } : { data, error: null, loading: false, at }); return; }
        // Only a real answer is kept (a network failure is tried again next time).
        try { const all = read(); all[isin] = { at, v: READING, data }; store.setItem(KEY, JSON.stringify(all)); } catch { /* full */ }
        setState({ data, error: null, loading: false, at });
      })
      .catch((e: unknown) => {
        if (!live) return;
        setState({ data: hit?.data ?? null, error: said(e), loading: false, at: hit?.at ?? null });
        const wait = again ? nextTry(n) : null;
        if (wait) timer = setTimeout(() => ask(n + 1), wait);
      });
    ask(0);
    return () => { live = false; clearTimeout(timer); };
  }, [isin, force, again]);
  return { ...state, reload: () => setForce((f) => f + 1) };
}
