import { useEffect, useState } from 'react';
import { useRetry } from '@/useRetry';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { fetchDaily, type DayQuote } from '@/recap';

/** Daily change of the lines, shared by the recap and the lines table; read again after 10 minutes. */
const FRESH = 10 * 60 * 1000;
let cache: { at: number; sig: string; daily: Map<string, DayQuote> } | null = null;
let pending: Promise<Map<string, DayQuote>> | null = null;
const listeners = new Set<() => void>();

export const linesSig = (state: AppState) => computePositions(state).filter((p) => p.qty > 0).map((p) => `${p.envelopeId}|${p.ticker}`).sort().join(',');

export async function getDaily(state: AppState, force = false): Promise<Map<string, DayQuote>> {
  const sig = linesSig(state);
  if (!force && cache && cache.sig === sig && Date.now() - cache.at < FRESH) return cache.daily;
  if (!force && pending) return pending;
  pending = fetchDaily(state).then((daily) => {
    cache = { at: Date.now(), sig, daily };
    listeners.forEach((fn) => fn());
    return daily;
  }).finally(() => { pending = null; });
  return pending;
}

/** Daily change of each line (key `envelopeId|ticker`), or null while it is being read. */
export function useDaily(state: AppState, enabled = true): Map<string, DayQuote> | null {
  const sig = linesSig(state);
  const [, tick] = useState(0), again = useRetry();
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  useEffect(() => {
    if (enabled && sig) void getDaily(state).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled, again]);
  return cache && cache.sig === sig ? cache.daily : null;
}
