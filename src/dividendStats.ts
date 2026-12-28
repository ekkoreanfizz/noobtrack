import { readPart, writePart } from '@/keptCloses';
import { dayOf, type ClosesInfo } from '@/lineCloses';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { dividendLines } from '@/dividendsAuto';
import { isContractKind } from '@/contracts';

/** Ten years of dividends per line, and what they say: yield, regularity, growth, total return. */
export interface DivHistory { currency: string | null; dividends: { date: string; amount: number }[]; /** Euros for one unit of the listing currency today. */ toEur?: number | null; splits?: { date: string; from: number; to: number }[] }
export type DivResults = Record<string, DivHistory | { error: string }>;
/** A year of dividends per share; `special`: the part of it paid once, outside the usual payments. */
export interface DivYear { year: number; amount: number; special?: number }
export type Tone = 'ok' | 'mid' | 'warn';
export interface Tag { label: string; tone: Tone; hint: string }
export interface LineDividend {
  key: string; envelopeId: string; ticker: string; name: string; kind: string;
  qty: number; value: number; cost: number; avgCost: number; price: number;
  /** Euros for one unit of the listing currency (1 for euros), null when unknown. */
  toEur: number | null;
  /** Paid per share over the last 12 months, in euros. */
  perShare12: number;
  yieldPct: number | null; yocPct: number | null;
  /** Per share, complete years only (oldest first), in the listing currency. */
  years: DivYear[];
  /** Current year so far, per share. */
  thisYear: number;
  noCutYears: number; cutYear: number | null; growthPct: number | null;
  /** Dividends noted in the app for this line, in euros. */
  received: number; totalReturnPct: number | null;
  /** Share kept after tax on a dividend: 1 inside a PEA (taxed when withdrawn), after flat tax elsewhere. */
  netFactor: number;
  payoutRatio: number | null;
  tags: Tag[];
}

const YEARS_BACK = 11;
/** `kept`: written on this computer too (another card can have read it first, without keeping it). */
let cache: { at: number; key: string; results: DivResults; kept?: boolean } | null = null;
let pending: { key: string; p: Promise<DivResults> } | null = null;

export async function fetchDividendHistory(state: AppState, force = false, today = new Date()): Promise<DivResults> {
  const tickers = [...new Set(dividendLines(state).map((l) => l.ticker))].sort();
  if (!tickers.length) return {};
  const from = new Date(today); from.setFullYear(from.getFullYear() - YEARS_BACK); from.setMonth(0, 1);
  const key = tickers.join(',');
  if (!force && cache && cache.key === key && Date.now() - cache.at < 30 * 60 * 1000) return cache.results;
  // One request at a time for the same lines (two cards opening together share it).
  if (pending && pending.key === key) return pending.p;
  const p = (async () => {
    const resp = await fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers, from: from.toISOString().slice(0, 10) }) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const results = ((await resp.json()).results ?? {}) as DivResults;
    cache = { at: Date.now(), key, results };
    return results;
  })().finally(() => { pending = null; });
  pending = { key, p };
  return p;
}

/** The history for the screens: the last one known at once, then the new one when it is read. Returns what stops it. */
export function watchDividendHistory(state: AppState, to: { got: (r: DivResults, info: ClosesInfo) => void; failed: () => void }): () => void {
  let live = true;
  const key = [...new Set(dividendLines(state).map((l) => l.ticker))].sort().join(',');
  void (async () => {
    const fresh = !!cache && cache.key === key && Date.now() - cache.at < 30 * 60 * 1000;
    const part = !key || (fresh && cache!.kept) ? null : await readPart<{ key: string; results: DivResults }>('dividendes');
    const before = part?.value.key === key ? part.value.results : null;
    const old = before && dayOf(part!.at) < dayOf(Date.now()) ? dayOf(part!.at) : null;
    if (!live) return;
    if (before && !fresh) to.got(before, { old, failed: false });
    try {
      const read = await fetchDividendHistory(state);
      // A title Yahoo did not answer for this time keeps its last history.
      const again = Object.keys(read).filter((t) => 'error' in read[t] && before?.[t] && !('error' in before[t]));
      const now: DivResults = again.length ? { ...read, ...Object.fromEntries(again.map((t) => [t, before![t]])) } : read;
      // Kept with the day of its oldest reading.
      const mine = cache;
      if (mine?.results === read && !mine.kept && Object.values(now).some((x) => !('error' in x))) { mine.kept = true; void writePart('dividendes', { key, results: now }, again.length ? part!.at : Date.now()); }
      if (live) to.got(now, { old: again.length ? old : null, failed: again.length > 0 });
    } catch { if (live) { if (before) to.got(before, { old, failed: true }); else to.failed(); } }
  })();
  return () => { live = false; };
}

const DAY = 864e5, NEAR = 45;
/**
 * Payments made once, on top of the usual ones: the year has more payments than the year before and the year after,
 * and nothing was paid around the same date (45 days) in either. TotalEnergies’ 1 € of December 2022, for example.
 * A company moving from 1 to 2 payments a year keeps them the year after: not special. A year that has no complete
 * year after it is left as it is: too early to tell.
 */
export function specialDividends(divs: { date: string; amount: number }[], today = new Date()): Set<string> {
  const byYear = new Map<number, string[]>();
  for (const d of divs) { const y = Number(d.date.slice(0, 4)); byYear.set(y, [...(byYear.get(y) ?? []), d.date]); }
  const out = new Set<string>();
  const at = (iso: string, shift: number) => Date.UTC(Number(iso.slice(0, 4)) + shift, Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  for (const [y, dates] of byYear) {
    const before = byYear.get(y - 1) ?? [], after = byYear.get(y + 1) ?? [];
    if (!before.length || !after.length || y + 1 >= today.getFullYear()) continue;
    const extra = dates.length - Math.max(before.length, after.length);
    if (extra <= 0) continue;
    const gap = (d: string) => Math.min(...divs.flatMap((o) => { const s = Number(o.date.slice(0, 4)) - y; return Math.abs(s) <= 2 && s !== 0 ? [Math.abs(at(o.date, -s) - at(d, 0)) / DAY] : []; }));
    dates.map((d) => ({ d, g: gap(d) })).filter((x) => x.g > NEAR).sort((a, b) => b.g - a.g).slice(0, extra).forEach((x) => out.add(x.d));
  }
  return out;
}

/** Yearly totals per share: complete years only, the current one apart. */
export function yearTotals(divs: { date: string; amount: number }[], today = new Date()): { years: DivYear[]; thisYear: number } {
  const cur = today.getFullYear();
  const once = specialDividends(divs, today), special = new Map<number, number>();
  for (const d of divs) if (once.has(d.date)) { const y = Number(d.date.slice(0, 4)); special.set(y, (special.get(y) ?? 0) + d.amount); }
  const map = new Map<number, number>();
  for (const d of divs) { const y = Number(d.date.slice(0, 4)); map.set(y, (map.get(y) ?? 0) + d.amount); }
  const first = Math.min(...map.keys());
  const years: DivYear[] = [];
  // Years with no payment between two paying years count as 0 (a dividend skipped).
  for (let y = Number.isFinite(first) ? first : cur; y < cur; y++) years.push({ year: y, amount: +(map.get(y) ?? 0).toFixed(6), ...(special.has(y) ? { special: +special.get(y)!.toFixed(6) } : {}) });
  return { years: years.slice(-10), thisYear: map.get(cur) ?? 0 };
}

/** The usual dividend of a year, without what was paid once. */
const usual = (y: DivYear) => y.amount - (y.special ?? 0);

/** Years in a row without a lower yearly dividend (a drop of more than 1 % counts, special payments left out), and the last drop. */
export function regularity(years: DivYear[]): { noCutYears: number; cutYear: number | null } {
  let n = 0;
  for (let i = years.length - 1; i > 0; i--) {
    if (usual(years[i]) < usual(years[i - 1]) * 0.99) return { noCutYears: n, cutYear: years[i].year };
    n++;
  }
  return { noCutYears: n, cutYear: null };
}

/** Yearly growth of the dividend over the last 5 complete years (3 at least). */
export function growth(years: DivYear[]): number | null {
  const paid = years.map((y) => ({ year: y.year, amount: usual(y) })).filter((y) => y.amount > 0);
  if (paid.length < 4) return null;
  const last = paid[paid.length - 1];
  const base = paid[Math.max(0, paid.length - 6)];
  const n = last.year - base.year;
  if (n < 3 || base.amount <= 0) return null;
  return (Math.pow(last.amount / base.amount, 1 / n) - 1) * 100;
}

const pc = (v: number, d = 1) => `${v.toFixed(d).replace('.', ',')}\u00a0%`;

/** The coloured labels at the top of the sheet: plain rules, shown in their hint. */
export function tagsFor(l: Pick<LineDividend, 'years' | 'noCutYears' | 'cutYear' | 'growthPct' | 'yieldPct' | 'payoutRatio' | 'price' | 'avgCost'>): Tag[] {
  const out: Tag[] = [];
  const paidYears = l.years.filter((y) => y.amount > 0).length;
  if (l.cutYear) out.push({ label: `A baissé en ${l.cutYear}`, tone: 'warn', hint: 'Le dividende de cette année-là était plus bas que celui de l’année d’avant.' });
  else if (paidYears >= 5) out.push({ label: `Régulier : pas de baisse en ${l.noCutYears} ans`, tone: 'ok', hint: 'Chaque année, le dividende a été au moins égal à celui de l’année d’avant.' });
  const once = [...l.years].reverse().find((y) => y.special);
  if (once) out.push({ label: `Dividende exceptionnel en ${once.year}`, tone: 'mid', hint: `Versé une seule fois, en plus des dividendes habituels (${once.special!.toFixed(2).replace('.', ',')} par action) : il n’est pas compté pour dire si le dividende monte ou baisse.` });
  if (l.growthPct !== null) {
    if (l.growthPct >= 3) out.push({ label: `En hausse : +${pc(l.growthPct)}/an`, tone: 'ok', hint: 'Hausse moyenne du dividende par action sur les 5 dernières années complètes.' });
    else if (l.growthPct <= -3) out.push({ label: `En baisse : ${pc(l.growthPct)}/an`, tone: 'warn', hint: 'Baisse moyenne du dividende par action sur les 5 dernières années complètes.' });
    else out.push({ label: 'Stable', tone: 'mid', hint: 'Le dividende par action a peu bougé sur les 5 dernières années (entre −3 et +3 % par an).' });
  }
  if (l.yieldPct !== null) {
    const dropped = l.avgCost > 0 && l.price < l.avgCost * 0.75;
    if (l.yieldPct >= 8 || (l.yieldPct >= 6 && dropped)) out.push({ label: 'Rendement très élevé : vérifie le cours', tone: 'warn', hint: 'Un rendement très haut vient souvent d’un cours qui a chuté : le dividende peut être réduit ensuite.' });
    else if (l.yieldPct >= 5) out.push({ label: 'Rendement élevé', tone: 'mid', hint: '5 % ou plus du cours actuel.' });
    else if (l.yieldPct >= 2) out.push({ label: 'Rendement moyen', tone: 'mid', hint: 'Entre 2 et 5 % du cours actuel.' });
    else if (l.yieldPct > 0) out.push({ label: 'Rendement faible', tone: 'mid', hint: 'Moins de 2 % du cours actuel.' });
  }
  if (l.payoutRatio !== null) {
    if (l.payoutRatio > 100) out.push({ label: 'Verse plus que son bénéfice', tone: 'warn', hint: 'Plus de 100 % du bénéfice reversé : ça ne peut pas durer sans s’endetter ou puiser dans les réserves.' });
    else if (l.payoutRatio > 70) out.push({ label: 'Part du bénéfice élevée', tone: 'warn', hint: 'Entre 70 et 100 % du bénéfice reversé : peu de marge si les bénéfices baissent.' });
    else out.push({ label: 'Part du bénéfice soutenable', tone: 'ok', hint: '70 % du bénéfice ou moins reversé : de la marge si les bénéfices baissent.' });
  }
  return out;
}

export function lineDividends(state: AppState, results: DivResults, today = new Date()): LineDividend[] {
  const iso = today.toISOString().slice(0, 10);
  const yearAgo = new Date(today); yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const positions = computePositions(state).filter((p) => p.qty > 0);
  const out: LineDividend[] = [];
  for (const p of positions) {
    const env = state.brokerEnvelopes.find((e) => e.id === p.envelopeId);
    if (!env || isContractKind(env.kind)) continue;
    const r = results[p.ticker];
    if (!r || 'error' in r) continue;
    out.push(lineOf(state, p, env.kind, r, iso, yearAgo.toISOString().slice(0, 10), today));
  }
  return out;
}

function lineOf(state: AppState, p: ComputedPosition, kind: string, r: DivHistory, iso: string, yearAgo: string, today: Date): LineDividend {
  const env = state.brokerEnvelopes.find((e) => e.id === p.envelopeId)!;
  const h = state.holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
  const toEur = r.currency === 'EUR' ? 1 : r.currency === 'USD' && p.priceCcy && p.price > 0 ? p.price / p.priceCcy : r.toEur ?? null;
  const last12 = r.dividends.filter((d) => d.date > yearAgo && d.date <= iso).reduce((s, d) => s + d.amount, 0);
  const perShare12 = toEur ? last12 * toEur : 0;
  const { years, thisYear } = yearTotals(r.dividends, today);
  const reg = regularity(years);
  const g = growth(years);
  const fx = env.currency === 'USD' && env.fxRate ? env.fxRate : 1;
  const received = (state.dividends ?? []).filter((d) => d.envelopeId === p.envelopeId && d.ticker === p.ticker).reduce((s, d) => s + d.amount / fx, 0);
  const tax = state.brokerTaxConfig?.[env.kind as keyof typeof state.brokerTaxConfig];
  const netFactor = kind === 'PEA' || kind === 'PEA-PME' ? 1 : 1 - ((tax?.flatTax ?? 12.8) + (tax?.socialContrib ?? 18.6)) / 100;
  const base = {
    key: `${p.envelopeId}|${p.ticker}`, envelopeId: p.envelopeId, ticker: p.ticker, name: p.name, kind,
    qty: p.qty, value: p.value, cost: p.cost, avgCost: p.avgCost, price: p.price, toEur, perShare12,
    yieldPct: toEur && p.price > 0 && perShare12 > 0 ? (perShare12 / p.price) * 100 : null,
    yocPct: toEur && p.avgCost > 0 && perShare12 > 0 ? (perShare12 / p.avgCost) * 100 : null,
    years, thisYear, noCutYears: reg.noCutYears, cutYear: reg.cutYear, growthPct: g, received,
    totalReturnPct: p.cost > 0 ? ((p.value + received - p.cost) / p.cost) * 100 : null,
    netFactor, payoutRatio: typeof h?.payoutRatio === 'number' ? h.payoutRatio : null,
  };
  return { ...base, tags: tagsFor(base) };
}

/** A line without its dividend history (assurance vie, PER, or history not read): enough for « Cours et risque ». */
export function plainLine(state: AppState, p: ComputedPosition, today = new Date()): LineDividend {
  const env = state.brokerEnvelopes.find((e) => e.id === p.envelopeId);
  const h = state.holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
  const iso = today.toISOString().slice(0, 10);
  return lineOf(state, p, env?.kind ?? '', { currency: h?.currency === 'USD' ? 'USD' : 'EUR', dividends: [] }, iso, iso, today);
}
