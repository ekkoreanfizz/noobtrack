import { useEffect, useRef } from 'react';
import type { AppState, FetchedExposure, Holding } from '@/types';
import { isFund, presetFor } from '@/exposure';
import { mapWeights } from '@/fundNames';
import { isCommodity } from '@/allocation';

/** justETF is read again after this many days (and a fund it doesn't know, after a month). */
const REFRESH_DAYS = 90;
const RETRY_NOT_FOUND_DAYS = 30;
const today = () => new Date().toISOString().slice(0, 10);
const ageDays = (d: string) => (Date.now() - new Date(d).getTime()) / 86400000;
const isinOf = (h: Holding) => (h.isin ?? '').trim().toUpperCase();

/** Where a fund's countries and sectors come from, in the order the app uses them. */
export type FundSource = 'collé' | 'fiche' | 'justetf' | 'introuvable' | 'aucune';
export function fundSource(h: Holding): FundSource {
  if (h.exposure) return 'collé';
  if (presetFor(h)) return 'fiche';
  if (h.fetched && !h.fetched.notFound) return 'justetf';
  if (h.fetched?.notFound) return 'introuvable';
  return 'aucune';
}

/** A fund justETF should be asked about: no pasted composition, no preset, figures missing or old. */
export function needsFetch(h: Holding): boolean {
  if (!isFund(h) || !isinOf(h) || h.exposure || presetFor(h) || isCommodity(h, h.name)) return false;
  const f = h.fetched;
  if (!f) return true;
  return ageDays(f.fetchedAt) > (f.notFound ? RETRY_NOT_FOUND_DAYS : REFRESH_DAYS);
}

/** Asks the app's server to read the justETF page. Throws when the site can't be reached. */
export async function fetchFund(isin: string): Promise<FetchedExposure> {
  const resp = await fetch('/api/justetf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isin }) });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error || `réponse ${resp.status}`);
  if (data.notFound) return { fetchedAt: today(), notFound: true };
  return { fetchedAt: today(), countries: mapWeights(data.countries ?? {}, 'countries'), sectors: mapWeights(data.sectors ?? {}, 'sectors') };
}

/** Puts what was read on every line of that fund (the same ETF can be in several accounts). */
export const applyFetched = (p: AppState, isin: string, fetched: FetchedExposure): AppState => ({
  ...p, holdings: p.holdings.map((h) => (isinOf(h) === isin ? { ...h, fetched } : h)),
});

/**
 * Reads justETF for the funds that need it, one at a time, a second apart (no load on the site).
 * Each fund is tried once per session: a network failure is retried at the next start.
 */
export function useFundAutoFetch(state: AppState, set: (fn: (p: AppState) => AppState) => void) {
  const tried = useRef(new Set<string>());
  const busy = useRef(false);
  useEffect(() => {
    if (busy.current) return;
    const todo = [...new Set(state.holdings.filter(needsFetch).map(isinOf))].filter((i) => !tried.current.has(i));
    if (!todo.length) return;
    busy.current = true;
    (async () => {
      for (const isin of todo) {
        tried.current.add(isin);
        try { const f = await fetchFund(isin); set((p) => applyFetched(p, isin, f)); } catch { /* offline: next start */ }
        await new Promise((r) => setTimeout(r, 1000));
      }
      busy.current = false;
    })();
  }, [state.holdings, set]);
}
