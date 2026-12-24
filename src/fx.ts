import { store } from '@/store';
import { useEffect, useState } from 'react';

/**
 * EUR/USD rate (dollars for 1 euro) from the ECB reference rates, kept locally.
 * Used to value lines quoted in dollars; the rate of each purchase is stored
 * in its order and never changes afterwards.
 */
export interface FxRate { usd: number; date: string; at: number }

export const FX_KEY = 'noobtrack-fx';
export const FX_EVENT = 'noobtrack:fx';
const MAX_AGE_MS = 6 * 3600 * 1000;

export function getFx(): FxRate | null {
  try {
    const v = JSON.parse(store.getItem(FX_KEY) ?? 'null');
    return v && typeof v.usd === 'number' && v.usd > 0 && typeof v.date === 'string' ? v : null;
  } catch {
    return null;
  }
}

function saveFx(fx: FxRate) {
  try { store.setItem(FX_KEY, JSON.stringify(fx)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(FX_EVENT));
}

/** Fetches the latest ECB rate (at most every 6 h unless forced). Returns the rate in use. */
export async function refreshFx(force = false): Promise<FxRate | null> {
  const cur = getFx();
  if (!force && cur && Date.now() - cur.at < MAX_AGE_MS) return cur;
  try {
    const resp = await fetch('/api/fx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!resp.ok) return cur;
    const j = await resp.json();
    const usd = Number(j?.rates?.USD);
    if (!(usd > 0) || typeof j?.date !== 'string') return cur;
    const fx = { usd, date: j.date, at: Date.now() };
    saveFx(fx);
    return fx;
  } catch {
    return cur;
  }
}

/** Current rate; fetched from the ECB only when `needed` (a dollar line exists or is being typed). */
export function useFx(needed = true): FxRate | null {
  const [fx, setFx] = useState<FxRate | null>(getFx);
  useEffect(() => {
    const on = () => setFx(getFx());
    window.addEventListener(FX_EVENT, on);
    return () => window.removeEventListener(FX_EVENT, on);
  }, []);
  useEffect(() => {
    if (needed) void refreshFx();
  }, [needed]);
  return fx;
}

/** Dollars for 1 euro to value a dollar account: today's ECB rate, else the one set at creation. */
export const envFxRate = (env: { currency?: 'USD'; fxRate?: number }): number =>
  env.currency === 'USD' ? (getFx()?.usd ?? env.fxRate ?? 0) : 1;

/** Cash of an account in euros (a dollar account is converted at today's rate). */
export const cashEur = (env: { cash: number; currency?: 'USD'; fxRate?: number }): number => {
  if (env.currency !== 'USD') return env.cash ?? 0;
  const r = envFxRate(env);
  return r > 0 ? env.cash / r : 0;
};

/** Can this kind of account be kept in dollars? A PEA only takes EU/EEA companies, in euros. */
export const allowsUsd = (kind?: string) => kind !== 'PEA' && kind !== 'PEA-PME';

export const usdFmt = (v: number, digits = 2) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);

export const fxDateFr = (iso: string) => iso.split('-').reverse().join('/');
