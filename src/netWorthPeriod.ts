import type { AppState, Snapshot } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { realizedGains } from '@/realized';

/**
 * « Évolution du patrimoine » between two recorded days: post by post (objets de valeur included),
 * and the change split in two: what the investments really earned, and the rest (money added, or
 * accounts and lines typed into the app).
 */
export type PostKey = 'savings' | 'investments' | 'valuables' | 'realEstate' | 'employeeSavings';
export const POSTS: { key: PostKey; label: string }[] = [
  { key: 'savings', label: 'Épargne' },
  { key: 'investments', label: 'Investissements' },
  { key: 'valuables', label: 'Objets de valeur' },
  { key: 'realEstate', label: 'Immobilier (net du crédit)' },
  { key: 'employeeSavings', label: 'Épargne salariale' },
];

/** A post of a day; the objets de valeur of the days recorded before they were kept apart are what the total has more. */
export function postOf(s: NetWorthSnapshot, k: PostKey): number {
  if (k !== 'valuables') return s[k] || 0;
  if (typeof s.valuables === 'number') return s.valuables;
  const rest = s.total - (s.savings || 0) - (s.investments || 0) - (s.realEstate || 0) - (s.employeeSavings || 0);
  return Math.abs(rest) < 0.5 ? 0 : rest;
}

/** The day asked, or the last day recorded before it (the app records a day only when it is opened). */
export const at = <T extends { date: string }>(rows: T[], d: string): T | undefined => [...rows].reverse().find((s) => s.date <= d) ?? rows[0];

export type PeriodKey = '1w' | '1m' | '6m' | '1y' | 'all';
export function periodFrom(key: PeriodKey, last: string, first: string): string {
  if (key === 'all') return first;
  const d = new Date(`${last}T12:00:00Z`);
  if (key === '1w') d.setUTCDate(d.getUTCDate() - 7);
  else d.setUTCMonth(d.getUTCMonth() - (key === '1m' ? 1 : key === '6m' ? 6 : 12));
  const iso = d.toISOString().slice(0, 10);
  return iso < first ? first : iso;
}

/**
 * What the investments earned from day a to day b: change of (value − money put in) of the broker accounts,
 * plus the gains of the sales and the dividends noted in between. Typed lines and deposits count for nothing.
 */
export function investGain(state: Pick<AppState, 'brokerOrders' | 'dividends'>, pf: Snapshot[], from: string, to: string): number | null {
  const a = at(pf, from), b = at(pf, to);
  if (!a || !b || a.date >= b.date) return null;
  const inside = (d: string) => d > a.date && d <= b.date;
  // Sales between the two days only.
  const upTo = (d: string) => realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date <= d) }).total;
  const realized = upTo(b.date) - upTo(a.date);
  const divs = (state.dividends ?? []).filter((d) => inside(d.date)).reduce((s, d) => s + d.amount, 0);
  return (b.value - b.cost) - (a.value - a.cost) + realized + divs;
}

const DAY = 864e5;
/** No % while the history is under a month old from its first day: it would count what was typed as a gain. */
export const showPct = (first: string, from: string) => (new Date(from).getTime() - new Date(first).getTime()) / DAY >= 30;

/**
 * What the investments earned since the start of the month (sales, dividends and the rise or fall of the lines),
 * money put in left out. From the last day recorded before the month, or the first day of the history.
 */
export function gainThisMonth(state: Pick<AppState, 'brokerOrders' | 'dividends'>, pf: Snapshot[], today = new Date()): { gain: number; since: string } | null {
  if (!pf.length) return null;
  const monthStart = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const before = pf.filter((s) => s.date < monthStart).at(-1);
  const from = before?.date ?? pf.find((s) => s.date >= monthStart)?.date;
  const last = pf.at(-1)!.date;
  if (!from || from >= last) return null;
  const gain = investGain(state, pf, from, last);
  return gain === null ? null : { gain, since: before ? monthStart : from };
}
