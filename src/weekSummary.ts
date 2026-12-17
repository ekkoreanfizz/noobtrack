import type { AppState, Snapshot } from '@/types';
import type { ComputedPosition } from '@/positions';
import type { Candle } from '@/priceStats';
import { changeOverDays } from '@/sectorRotation';
import { at, investGain } from '@/netWorthPeriod';
import { cleanName, keyOf, type DayQuote } from '@/recap';

/** « La semaine »: the markets over 7 days, what the investments earned (money added left out), best and worst lines. */
export const WEEK_INDICES = [
  { id: 'cac', label: 'CAC 40', ticker: '^FCHI' },
  { id: 'stoxx', label: 'Stoxx 600', ticker: '^STOXX' },
  { id: 'world', label: 'Monde (MSCI World)', ticker: 'CW8.PA' },
  { id: 'sp', label: 'S&P 500', ticker: '^GSPC' },
  { id: 'nasdaq', label: 'Nasdaq', ticker: '^IXIC' },
  { id: 'gold', label: 'Or', ticker: 'GC=F' },
] as const;

export interface WeekLine { key: string; name: string; pct: number; eur: number }
export interface Week {
  indices: { id: string; label: string; pct: number }[];
  from: string | null; to: string | null;
  /** From the days recorded by the app (money added left out); null when the app was not opened a week ago. */
  gain: { eur: number; pct: number | null; from: string } | null;
  /** Estimate on today's lines, when the recorded days don't reach a week back. */
  estimate: { eur: number; pct: number } | null;
  lines: WeekLine[];
}

const minusDays = (iso: string, n: number) => new Date(new Date(`${iso}T12:00:00Z`).getTime() - n * 864e5).toISOString().slice(0, 10);

export function buildWeek(state: Pick<AppState, 'brokerOrders' | 'dividends'>, positions: ComputedPosition[], daily: Map<string, DayQuote> | null,
  candles: Record<string, Candle[] | undefined>, pf: Snapshot[], today = new Date()): Week {
  const indices: Week['indices'] = [];
  let from: string | null = null, to: string | null = null;
  for (const i of WEEK_INDICES) {
    const c = changeOverDays(candles[i.ticker] ?? [], 7);
    if (!c) continue;
    indices.push({ id: i.id, label: i.label, pct: c.pct });
    if (i.id === 'cac' || !from) { from = c.from; to = c.to; }
  }
  const lines: WeekLine[] = [];
  for (const p of positions) {
    const sym = daily?.get(keyOf(p))?.symbol;
    const c = sym ? changeOverDays(candles[sym] ?? [], 7) : null;
    if (!c || p.value <= 0) continue;
    lines.push({ key: keyOf(p), name: cleanName(p.name), pct: c.pct, eur: p.value - p.value / (1 + c.pct / 100) });
  }
  lines.sort((a, b) => b.pct - a.pct);

  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const last = pf.at(-1)?.date;
  const start = minusDays(last ?? iso, 7);
  const a = pf.length ? at(pf, start) : undefined;
  let gain: Week['gain'] = null;
  // The recorded day must be close to a week back (not 3 days ago because the app was not opened).
  if (a && last && a.date <= start && a.date >= minusDays(start, 4)) {
    const g = investGain(state, pf, a.date, last);
    if (g !== null) gain = { eur: g, pct: a.value > 0 ? (g / a.value) * 100 : null, from: a.date };
  }
  const covered = lines.reduce((s, l) => s + positions.find((p) => keyOf(p) === l.key)!.value, 0);
  const est = lines.reduce((s, l) => s + l.eur, 0);
  const estimate = !gain && lines.length && covered > est ? { eur: est, pct: (est / (covered - est)) * 100 } : null;
  return { indices, from, to, gain, estimate, lines };
}
