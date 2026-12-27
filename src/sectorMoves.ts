import type { Candle } from '@/priceStats';
import { mondayOf, type Zone } from '@/sectorRotation';
import { MARKET, SECTOR_FUNDS, SECTORS, USUAL } from '@/sectorFunds';

/**
 * « Secteurs »: which sectors start again and which drop, over one period against the same length just before.
 * Everything is the sector fund's change minus the market fund's, in points. It describes, it does not predict.
 */
export type SectorPeriod = '1S' | '1M' | '3M' | '6M' | '1A';
export interface PeriodDef { id: SectorPeriod; /** 7 = the week since Monday, not the last 7 days. */ days: number; /** The start is moved by this many days to see if the sign holds. */ shift: number; /** Under this gap, « pas net ». */ min: number; name: string; now: string; before: string }
export const SECTOR_PERIODS: PeriodDef[] = [
  { id: '1S', days: 7, shift: 1, min: 1, name: 'Cette semaine, depuis lundi', now: 'cette semaine', before: 'la semaine d’avant' },
  { id: '1M', days: 30, shift: 3, min: 1, name: '1 mois', now: 'ce mois-ci', before: 'le mois d’avant' },
  { id: '3M', days: 91, shift: 7, min: 2, name: '3 mois', now: 'ces 3 mois', before: 'les 3 mois d’avant' },
  { id: '6M', days: 182, shift: 7, min: 2, name: '6 mois', now: 'sur 6 mois', before: 'les 6 mois d’avant' },
  { id: '1A', days: 365, shift: 14, min: 3, name: '1 an', now: 'sur 1 an', before: 'l’année d’avant' },
];

export type Move = 'entre' | 'tete' | 'stable' | 'sort' | 'retard';
export const MOVES: Move[] = ['entre', 'tete', 'stable', 'sort', 'retard'];
export const MOVE_LABEL: Record<Move, string> = { entre: '↗ Repart', tete: '↑ Toujours devant', stable: 'Pas net', sort: '↘ Décroche', retard: '↓ Toujours derrière' };

const back = (iso: string, days: number) => new Date(Date.parse(iso) - days * 86400000).toISOString().slice(0, 10);
/** Day whose close a period starts from. The week starts from the close before its Monday, like « Marché de la semaine ». */
export const startOf = (last: string, days: number) => (days === 7 ? back(mondayOf(last), 3) : back(last, days));
/** Start of the same length just before. */
const beforeOf = (last: string, days: number) => back(startOf(last, days), days);
/** Last close on this day or before it. */
function at(pts: Candle[], day: string): number | null {
  let lo = 0, hi = pts.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].date <= day) lo = m + 1; else hi = m; }
  return lo ? pts[lo - 1].close : null;
}
const change = (pts: Candle[], a: string, b: string) => { const x = at(pts, a), y = at(pts, b); return x && y ? (y / x - 1) * 100 : null; };
function gap(pts: Candle[], market: Candle[], a: string, b: string): number | null {
  const s = change(pts, a, b), m = change(market, a, b);
  return s === null || m === null ? null : s - m;
}

export interface SectorGap { gap: number; before: number; move: Move }
/** The sector's gap over the period and over the one before, and what it says (null when the prices are too short). */
export function sectorGap(pts: Candle[], market: Candle[], p: PeriodDef): SectorGap | null {
  const last = market[market.length - 1]?.date;
  if (!last) return null;
  const start = startOf(last, p.days);
  const now = gap(pts, market, start, last), before = gap(pts, market, beforeOf(last, p.days), start);
  if (now === null || before === null) return null;
  // A sign that flips when the start moves by a few days is not a movement.
  const holds = (p.days === 7 ? [1] : [-p.shift, p.shift]).every((d) => { const g = gap(pts, market, back(start, d), last); return g !== null && g * now > 0; });
  const move: Move = Math.abs(now) < p.min || !holds ? 'stable' : now > 0 ? (before <= 0 ? 'entre' : 'tete') : before > 0 ? 'sort' : 'retard';
  return { gap: now, before, move };
}

/** The gap alone, for a fund too young to have the period before. */
export function gapOnly(pts: Candle[], market: Candle[], p: PeriodDef): number | null {
  const last = market[market.length - 1]?.date;
  return last ? gap(pts, market, startOf(last, p.days), last) : null;
}

/** The market since Monday: its change, the close it starts from and the last day. */
export function weekSpan(market: Candle[]): { from: string; to: string; pct: number } | null {
  const last = market[market.length - 1]?.date;
  const from = last ? startOf(last, 7) : '', pct = last ? change(market, from, last) : null;
  return pct === null ? null : { from, to: last, pct };
}

/** Sector and market in % since the start of the period, on the market's days. */
export function sectorCurve(pts: Candle[], market: Candle[], days: number): { date: string; sector: number; market: number }[] {
  const last = market[market.length - 1]?.date;
  if (!last) return [];
  const start = startOf(last, days);
  const dates = market.filter((c) => c.date > start).map((c) => c.date);
  return [start, ...dates].flatMap((date) => {
    const s = change(pts, start, date), m = change(market, start, date);
    return s === null || m === null ? [] : [{ date, sector: s, market: m }];
  });
}

/** The gap with the market over both periods (about 40 points), and where the second one starts. */
export function gapLine(pts: Candle[], market: Candle[], days: number): { values: number[]; split: number } {
  const last = market[market.length - 1]?.date;
  if (!last) return { values: [], split: 0 };
  const from = beforeOf(last, days), mid = startOf(last, days);
  const all = market.filter((c) => c.date >= from).map((c) => c.date);
  const step = Math.max(1, Math.floor(all.length / 40));
  const dates = all.filter((_, i) => (all.length - 1 - i) % step === 0);
  return { values: dates.map((d) => gap(pts, market, from, d) ?? 0), split: dates.filter((d) => d < mid).length };
}

export type Verdict = 'bas' | 'haut' | 'mixte' | 'normal';
export const VERDICT_LABEL: Record<Verdict, string> = { bas: 'Moins cher que d’habitude', haut: 'Plus cher que d’habitude', mixte: 'Repères partagés', normal: 'Comme d’habitude' };
export interface SectorValue { forward: number | null; book: number | null; trailing: number | null }
export type SectorValues = Record<string, SectorValue | undefined>;

/**
 * Dear or not: the sector's PER and price/book, each divided by the market's, against their usual ratio.
 * Both must lean the same way (5 % each, 15 % together); one far off alone = « Repères partagés ».
 * The US pages give the past PER, like the history; the European ones only the expected PER (an approximation).
 */
export function verdictOf(zone: Zone, sector: string, values: SectorValues): { verdict: Verdict; score: number } | null {
  const v = values[sector], m = values[MARKET], usual = USUAL[zone][sector];
  const per = (x?: SectorValue) => (zone === 'us' ? x?.trailing : x?.forward) ?? null;
  const pv = per(v), pm = per(m);
  if (!v?.book || !m?.book || !pv || !pm || !usual) return null;
  const a = pv / pm / usual[0], b = v.book / m.book / usual[1];
  const x = Math.round((a - 1) * 100), y = Math.round((b - 1) * 100), score = Math.round((Math.sqrt(a * b) - 1) * 100);
  const lo = Math.min(x, y), hi = Math.max(x, y);
  const verdict: Verdict = hi <= -5 && score <= -15 ? 'bas' : lo >= 5 && score >= 15 ? 'haut' : (lo <= -15 && hi > -5) || (hi >= 15 && lo < 5) ? 'mixte' : 'normal';
  return { verdict, score };
}

export interface SectorLine { name: string; pts: Candle[]; gaps: Partial<Record<SectorPeriod, SectorGap>>; value: { verdict: Verdict; score: number } | null }
export interface SectorView { zone: Zone; market: Candle[]; last: string; lines: SectorLine[]; missing: string[] }

/** All the sectors of a zone, every period (null when the market fund could not be read). */
export function sectorView(zone: Zone, candles: Record<string, Candle[] | undefined>, values: SectorValues | null): SectorView | null {
  const z = SECTOR_FUNDS[zone];
  const market = candles[z.market] ?? [];
  if (market.length < 2) return null;
  const lines: SectorLine[] = [], missing: string[] = [];
  for (const [name, ticker] of Object.entries(z.funds)) {
    const pts = candles[ticker] ?? [];
    const gaps: SectorLine['gaps'] = {};
    for (const p of SECTOR_PERIODS) { const g = sectorGap(pts, market, p); if (g) gaps[p.id] = g; }
    if (Object.keys(gaps).length) lines.push({ name, pts, gaps, value: values ? verdictOf(zone, name, values) : null });
    else missing.push(name);
  }
  return lines.length ? { zone, market, last: market[market.length - 1].date, lines, missing } : null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const listOf = (names: string[]) => cap(names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0] ?? 'aucun');
/** Names of the sectors with this movement, furthest from the market first. */
export function namesOf(view: SectorView, p: SectorPeriod, move: Move): string[] {
  return view.lines.filter((l) => l.gaps[p]?.move === move).sort((a, b) => Math.abs(b.gaps[p]!.gap) - Math.abs(a.gaps[p]!.gap)).map((l) => l.name);
}
const COUNT = ['', '', '', '', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze'];
/** « L'énergie et la Tech repartent. L'industrie décroche. » */
export function sectorSentence(view: SectorView, p: SectorPeriod): string {
  const part = (move: Move, one: string, many: string, none: string) => {
    const names = namesOf(view, p, move);
    if (!names.length) return none;
    // Past three names, the count says more: the bars right below have the names.
    if (names.length > 3) return `${COUNT[names.length]} secteurs ${many}.`;
    return `${listOf(names.map((n) => SECTORS[n].named))} ${names.length > 1 || SECTORS[names[0]].plural ? many : one}.`;
  };
  return `${part('entre', 'repart', 'repartent', 'Aucun secteur ne repart nettement.')} ${part('sort', 'décroche', 'décrochent', 'Aucun ne décroche nettement.')}`;
}
