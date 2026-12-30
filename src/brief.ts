import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import type { Todo } from '@/todos';
import { cashEur } from '@/fx';
import { isContractKind } from '@/contracts';
import { inDays, isoOf, type AgendaEvent } from '@/agenda';
import { halfDay, nextClosed } from '@/marketDays';
import { cleanName, moodOf, type DayQuote, type MarketIndex } from '@/recap';
import type { ComputedPosition } from '@/positions';
import { dayGain, gainByName } from '@/dayGain';
import { eur0 } from '@/format';
import { store } from '@/store';

/** « Ta journée » and « À venir et à faire » of the overview: the last session in a sentence, and what comes next. */
export interface Brief {
  /** Day of the session (AAAA-MM-JJ). */
  day: string;
  eur: number; pct: number;
  /** What it is compared with, on the same day only. */
  bench: { words: string; pct: number } | null;
  /** The line that weighed the most in euros, then the one that moved the most in % (`eur` missing in the briefs kept before 1.9.20). */
  moves: { name: string; pct: number; eur?: number }[];
  mood: string | null;
}

const BENCH: [string, string][] = [['world', 'les actions mondiales'], ['stoxx', 'les actions européennes']];

export function buildBrief(positions: ComputedPosition[], daily: Map<string, DayQuote> | null, indices: MarketIndex[] | null): Brief | null {
  const gain = dayGain(positions, daily);
  const times = [...(daily?.values() ?? [])].map((d) => d.time).filter((t): t is string => !!t).sort();
  if (!gain || !times.length) return null;
  const day = isoOf(new Date(times[times.length - 1]));
  let bench: Brief['bench'] = null;
  for (const [id, words] of BENCH) {
    const i = indices?.find((x) => x.id === id);
    if (!bench && i && typeof i.changePercent === 'number' && i.marketTime && isoOf(new Date(i.marketTime)) === day) bench = { words, pct: i.changePercent };
  }
  // First the line that weighed the most in euros, then the one that moved the most among the others.
  const all = gainByName(positions, daily!);
  const top = [...all].sort((a, b) => Math.abs(b.eur) - Math.abs(a.eur))[0];
  const swing = all.filter((m) => m !== top).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
  const moves = [top, swing].filter((m) => m !== undefined);
  return { day, eur: gain.eur, pct: gain.pct, bench, moves, mood: moodOf(indices?.find((i) => i.id === 'vix')?.price ?? null)?.label ?? null };
}

/** Against the market: within 0.2 point it is the same. */
export const versus = (b: Brief) => (!b.bench ? null : Math.abs(b.pct - b.bench.pct) <= 0.2 ? 'comme' : b.pct > b.bench.pct ? 'mieux que' : 'moins bien que');

export const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
export const dayWord = (day: string, today: string) => {
  const n = Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
  return n <= 0 ? 'Aujourd’hui' : n === 1 ? 'Hier' : longDay(day).replace(/^./, (c) => c.toUpperCase());
};

/** « Aujourd’hui », « Hier » or the day of the last session read: on a closed day, its move is not today's. */
export function sessionWord(daily: Map<string, DayQuote> | null, now = new Date()): string {
  const last = [...(daily?.values() ?? [])].reduce<string | null>((m, d) => (d.time && (!m || d.time > m) ? d.time : m), null);
  return last ? dayWord(isoOf(new Date(last)), isoOf(now)) : 'Aujourd’hui';
}

// ── The last sessions, to look back ──
const KEY = 'noobtrack-briefs';
export function keptBriefs(): Brief[] { try { const l = JSON.parse(store.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } }
/** One per session: the last one read that day wins. */
export function keepBrief(b: Brief) {
  const list = [...keptBriefs().filter((x) => x.day !== b.day), b].sort((x, y) => x.day.localeCompare(y.day)).slice(-10);
  store.setItem(KEY, JSON.stringify(list));
}

// ── What comes next ──
export interface BriefRow { id: string; title: string; detail: string; go?: TabId; cta?: string; warn?: boolean; auto?: boolean }
export interface NextDividend { date: string; name: string; eur: number }
const CASH_FROM = 500;
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** Money waiting on the investment accounts (life insurance and PER have none to place). */
export function cashToPlace(state: AppState): { name: string; eur: number } | null {
  const best = state.brokerEnvelopes.filter((e) => !isContractKind(e.kind)).map((e) => ({ name: e.name, eur: cashEur(e) })).sort((a, b) => b.eur - a.eur)[0];
  return best && best.eur >= CASH_FROM ? best : null;
}

export function briefRows(state: AppState, todos: Todo[], events: AgendaEvent[], dividend: NextDividend | null, today: string): BriefRow[] {
  const dated: { at: string; row: BriefRow }[] = [];
  if (halfDay(today)) dated.push({ at: today, row: { id: 'demi', title: 'Aujourd’hui', detail: 'Demi-séance, la bourse de Paris ferme plus tôt' } });
  const closed = nextClosed(today, 3);
  if (closed) dated.push({ at: closed.date, row: { id: 'ferme', title: cap(inDays(closed.date, today)), detail: `${closed.name}, la bourse de Paris est fermée` } });
  // The user's own results first, then the central banks and the big figures, within the week.
  const soon = events.filter((e) => e.date >= today && Date.parse(e.date) - Date.parse(today) <= 7 * 864e5 && (e.tie || e.kind !== 'resultats'))
    .sort((a, b) => Number(!a.tie) - Number(!b.tie) || a.date.localeCompare(b.date)).slice(0, 2).sort((a, b) => a.date.localeCompare(b.date));
  for (const e of soon) dated.push({ at: e.date, row: { id: `${e.date}-${e.name}`, title: cap(inDays(e.date, today)), detail: `${e.kind === 'resultats' ? `Résultats ${e.name}` : e.name}${e.when ? `, ${e.when}` : ''}`, go: 'agenda' } });
  if (dividend && Date.parse(dividend.date) - Date.parse(today) <= 21 * 864e5) dated.push({ at: dividend.date, row: { id: 'dividende', title: `Vers le ${longDay(dividend.date).replace(/^\S+ /, '')}`, detail: `Dividende ${cleanName(dividend.name)}, environ ${eur0(dividend.eur)}`, go: 'investments' } });
  const todo = (t: Todo): BriefRow => ({ id: t.id, title: t.title, detail: t.detail, go: t.go, cta: t.cta, warn: t.kind === 'warn', auto: t.auto });
  const rows: BriefRow[] = [...todos.filter((t) => t.kind === 'warn').map(todo), ...dated.sort((x, y) => x.at.localeCompare(y.at)).map((x) => x.row)];
  const cash = cashToPlace(state);
  if (cash) rows.push({ id: 'cash', title: 'Liquidités', detail: `${eur0(cash.eur)} attendent sur ton compte ${cash.name}`, go: 'investments', cta: 'Voir' });
  rows.push(...todos.filter((t) => t.kind !== 'warn').map(todo));
  return rows;
}
