import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import type { DailyCloses } from '@/dailyPerformance';
import { assetClass } from '@/allocation';
import { continentOf } from '@/continents';
import { exposureOf } from '@/exposure';
import { lineKind } from '@/exposureLines';

/** « Mon risque »: how far today's lines fell, what past crises would cost, what weighs the most. Everything is in euros. */
export interface RiskLine { key: string; name: string; symbol: string | null; value: number; fund: boolean; /** Index used for a crisis older than the line (null: nothing fair to compare with). */ proxy: string | null }

export const PROXY_NAMES: Record<string, string> = { '^990100-USD-STRD': 'MSCI World', '^GSPC': 'S&P 500', '^FCHI': 'CAC 40', '^STOXX': 'STOXX Europe 600', EEM: 'actions des pays émergents', 'GC=F': 'or' };
const EMERGING = new Set(['Chine', 'Inde', 'Corée du Sud', 'Émirats arabes unis', 'Taïwan', 'Brésil', 'Afrique du Sud', 'Mexique', 'Indonésie', 'Thaïlande', 'Malaisie', 'Arabie saoudite', 'Turquie', 'Pologne', 'Autres pays émergents']);

/** The index closest to what a line holds: only for shares and gold. Bonds, property, euro funds and unlisted funds have none. */
export function proxyOf(h: Holding | undefined, name: string): string | null {
  const cls = assetClass(h, name);
  if (cls === 'Or') return 'GC=F';
  if (cls !== 'Actions') return null;
  const c = Object.entries(exposureOf(h).countries), part = (ok: (n: string) => boolean) => c.reduce((s, [n, p]) => s + (ok(n) ? p : 0), 0);
  if (part((n) => n === 'États-Unis') >= 80) return '^GSPC';
  if (part((n) => n === 'France') >= 70) return '^FCHI';
  if (part((n) => EMERGING.has(n)) >= 60 || /emergent|émergent|emerging/i.test(name)) return 'EEM';
  if (part((n) => continentOf(n) === 'Europe') >= 80) return '^STOXX';
  return '^990100-USD-STRD';
}

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
/** Yahoo's symbol of a line, null for a line it does not quote. */
export const symbolOf = (p: { ticker: string }, daily?: { symbol?: string }): string | null => daily?.symbol ?? (ISIN.test(p.ticker.toUpperCase()) ? null : p.ticker);

/** A fund hedged against currencies (« Hedged », « couvert ») does not follow the dollar. */
export const isHedged = (name: string) => /\bhedged\b|\bcouvert(e|ure)?\b/i.test(name) && !/unhedged/i.test(name);

/** The same title held in two accounts counts once. */
export function riskLines(positions: ComputedPosition[], holdings: Holding[], symbol: (p: ComputedPosition) => string | null): RiskLine[] {
  const m = new Map<string, RiskLine>();
  for (const p of positions) {
    if (!(p.value > 0)) continue;
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId), key = p.ticker.toUpperCase(), was = m.get(key);
    if (was) { was.value += p.value; continue; }
    m.set(key, { key, name: p.name, symbol: symbol(p), value: p.value, fund: lineKind(h) === 'etf', proxy: proxyOf(h, p.name) });
  }
  return [...m.values()].sort((a, b) => b.value - a.value);
}

const yearsAgo = (iso: string, n: number) => `${Number(iso.slice(0, 4)) - n}${iso.slice(4)}`;
/** Yahoo sometimes gives one absurd close between two normal ones: it is left out. */
function clean(c: DailyCloses): { d: string; v: number }[] {
  const all = [...c].map(([d, v]) => ({ d, v })).sort((a, b) => a.d.localeCompare(b.d));
  return all.filter((p, i) => { const a = all[i - 1]?.v, b = all[i + 1]?.v; return !(a && b && Math.abs(p.v / a - 1) > 0.35 && Math.abs(b / a - 1) < 0.2); });
}

export interface Fall { points: { date: string; pct: number }[]; worst: { date: string; pct: number; peak: string }; from: string; left: string[]; covered: number }
/**
 * How far below its last top the whole of today's lines was, each day, had they been held all along in the same numbers.
 * A line listed for less than 3 years would shorten everything: it is left out (and named), unless such lines are most of it.
 */
export function fallsOf(lines: RiskLine[], closes: Map<string, DailyCloses>, today: string): Fall | null {
  const total = lines.reduce((s, l) => s + l.value, 0);
  const read = lines.flatMap((l) => { const c = l.symbol ? closes.get(l.symbol.toUpperCase()) : undefined, pts = c ? clean(c) : []; return pts.length > 60 ? [{ l, pts }] : []; });
  if (!read.length || !total) return null;
  const old = read.filter((r) => r.pts[0].d <= yearsAgo(today, 3));
  const sum = (r: typeof read) => r.reduce((s, x) => s + x.l.value, 0);
  const kept = sum(old) >= sum(read) / 2 ? old : read;
  const from = kept.map((r) => r.pts[0].d).sort().at(-1)!;
  const days = [...new Set(kept.flatMap((r) => r.pts.map((p) => p.d)))].filter((d) => d >= from).sort();
  const at = kept.map(() => 0);
  let top = 0, peak = from, worst = { date: from, pct: 0, peak: from };
  const points = days.map((d) => {
    let v = 0;
    kept.forEach((r, i) => { while (at[i] + 1 < r.pts.length && r.pts[at[i] + 1].d <= d) at[i]++; v += r.l.value * (r.pts[at[i]].v / r.pts.at(-1)!.v); });
    if (v >= top) { top = v; peak = d; }
    const pct = (v / top - 1) * 100;
    if (pct < worst.pct) worst = { date: d, pct, peak };
    return { date: d, pct: +pct.toFixed(2) };
  });
  return { points, worst, from, left: lines.filter((l) => !kept.some((r) => r.l === l)).map((l) => l.name), covered: sum(kept) / total };
}

/**
 * `back`: from the record of the world's shares (MSCI World, in dollars, without dividends) to the day it was reached again:
 * 31/10/2007 → 06/03/2014, 12/02/2020 → 26/08/2020, 04/01/2022 → 07/02/2024.
 * `homes`: change of the old homes in France, in % (Insee): −9.3 over one year at the 2nd quarter of 2009; prices went up in the first half of 2020 and all through 2022.
 */
export const CRISES = [
  { id: '2008', name: 'crise financière', months: 16, dates: 'du 31 octobre 2007 au 9 mars 2009', back: '6 ans et 4 mois', homes: -9.3 },
  { id: '2020', name: 'Covid', months: 1, dates: 'du 19 février au 18 mars 2020', back: '6 mois', homes: 0 },
  { id: '2022', name: 'hausse des taux', months: 9, dates: 'du 3 janvier au 12 octobre 2022', back: '2 ans et 1 mois', homes: 0 },
];
export type CrisisResults = Record<string, { changes: Record<string, number | null> } | { error: string }>;
export interface CrisisLoss { id: string; loss: number; pct: number; /** Value of the lines counted. */ base: number; /** Lines counted with an index, not listed yet. */ byIndex: string[]; /** Lines left out: no price then, and no fair index. */ left: string[] }

export function crisisLosses(lines: RiskLine[], res: CrisisResults): CrisisLoss[] {
  const change = (s: string | null, id: string) => { const r = s ? res[s] : undefined; return r && 'changes' in r ? r.changes[id] : null; };
  return CRISES.map(({ id }) => {
    const byIndex: string[] = [], left: string[] = [];
    let loss = 0, base = 0;
    for (const l of lines) {
      const own = change(l.symbol, id), pct = own ?? change(l.proxy, id);
      if (pct === null || pct === undefined) { left.push(l.name); continue; }
      if (own === null || own === undefined) byIndex.push(l.name);
      loss += (l.value * pct) / 100; base += l.value;
    }
    return { id, loss, pct: base ? (loss / base) * 100 : 0, base, byIndex, left };
  });
}

export interface WealthPart { name: string; now: number; /** null: not worked out, counted as it is. */ change: number | null }
/** The whole wealth through a past crisis: the lines as in `crisisLosses`, the homes as the old homes in France (the loan does not move), the rest as it is. */
export function wealthCrisis(w: { investmentsTotal: number; realEstateGross: number; realEstateNet: number; savingsTotal: number; employeeSavingsTotal: number; valuablesTotal: number; otherDebt: number; netWorth: number }, crisis: CrisisLoss) {
  const homes = CRISES.find((c) => c.id === crisis.id)!.homes;
  const parts: WealthPart[] = [
    { name: 'Placements', now: w.investmentsTotal, change: crisis.loss },
    { name: 'Immobilier, crédit déduit', now: w.realEstateNet, change: (w.realEstateGross * homes) / 100 },
    { name: 'Livrets', now: w.savingsTotal, change: 0 },
    { name: 'Épargne salariale', now: w.employeeSavingsTotal, change: null },
    { name: 'Objets de valeur', now: w.valuablesTotal, change: null },
    { name: 'Autres crédits', now: -w.otherDebt, change: 0 },
  ].filter((p) => Math.abs(p.now) >= 0.5 || Math.abs(p.change ?? 0) >= 0.5);
  const change = parts.reduce((s, p) => s + (p.change ?? 0), 0);
  return { parts, change, after: w.netWorth + change, pct: w.netWorth > 0 ? (change / w.netWorth) * 100 : null };
}

let kept: { key: string; p: Promise<CrisisResults> } | null = null;
/** Past crises don't change: read once per set of lines while the app is open. */
export function fetchCrises(lines: RiskLine[]): Promise<CrisisResults> {
  const symbols = [...new Set(lines.flatMap((l) => [l.symbol, l.proxy]).filter((s): s is string => !!s))].sort(), key = symbols.join(',');
  if (!symbols.length) return Promise.resolve({});
  if (kept?.key === key) return kept.p;
  const p = fetch('/api/crises', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols }) })
    .then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return ((await r.json()).results ?? {}) as CrisisResults; });
  kept = { key, p };
  p.then((r) => { if (Object.values(r).some((x) => 'error' in x)) kept = null; }, () => { kept = null; });
  return p;
}
