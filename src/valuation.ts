import type { Candle } from '@/priceStats';
import { specialDividends } from '@/dividendStats';

/**
 * « Chère ou pas ? »: what a share usually costs, by fixed rules (no AI, no advice). For each figure per share (profit,
 * cash…): the usual multiple is the median, day by day, of price ÷ figure over the 10 years ending today; usual price =
 * usual multiple × today's figure. Then the straight line of the price since 2003 and the usual yield of the dividend.
 * Backtested on the PER alone, « cheap » shares did no better than « expensive » ones: this informs, it is not a signal.
 */
export type Field = 'eps' | 'fcf' | 'ocf' | 'bv';
export interface ValueYear { end: string; eps?: number; fcf?: number; ocf?: number; bv?: number }
export interface Balance { end: string; netDebt?: number; currentAssets?: number; liabilities?: number }
export interface ValuationData {
  name?: string; sector?: string | null; industry?: string | null; currency?: string; accounts?: string; years?: ValueYear[];
  ttm?: { end: string; eps?: number; fcf?: number; ocf?: number } | null; balance?: Balance[]; sources?: ('yahoo' | 'sec' | 'esef' | 'cmc')[]; checked?: number; reason?: string;
  /** A source did not answer: read again sooner. */
  partial?: boolean;
}
export type MarkKey = 'per' | 'fcf' | 'ocf' | 'div' | 'trend' | 'pb' | 'peers';
export interface Mark {
  key: MarkKey; name: string; ratio: string; help: string; calc: string;
  /** The usual price by this figure. */
  price: number;
  /** Today's multiple and the usual one (a yield in % for the dividend). */
  now: number; usual: number;
  /** Part of the days of the period when the share was cheaper than today, in %. */
  rank: number | null;
  /** Counted from the start; else `why` says what is missing. */
  on: boolean; why?: string;
}
export interface Trend { a: number; b: number; sd: number; from: string; years: number; fit: number; at: (date: string) => number }

const DAY = 864e5, YEAR = 365.25 * DAY;
export const YEARS = 10;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return !s.length ? NaN : s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const n1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n2 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The last 12 months known at any day: the year that just ended, half of it and half of the next six months later, then the last 12 months published. */
export function twelveMonths(data: ValuationData, f: Field): (t: number) => number | undefined {
  const pts: { t: number; v: number }[] = [], ys = (data.years ?? []).filter((y) => y[f] !== undefined);
  ys.forEach((y, i) => {
    pts.push({ t: ms(y.end), v: y[f]! });
    const next = ys[i + 1];
    if (next && ms(next.end) - ms(y.end) < 1.2 * YEAR) pts.push({ t: ms(y.end) + YEAR / 2, v: (y[f]! + next[f]!) / 2 });
  });
  const now = f === 'bv' ? undefined : data.ttm?.[f];
  if (now !== undefined && data.ttm) pts.push({ t: ms(data.ttm.end), v: now });
  pts.sort((a, b) => a.t - b.t);
  // A figure is worth a year and a half at most: a hole stays a hole.
  return (t) => { let hit: { t: number; v: number } | undefined; for (const p of pts) { if (p.t > t) break; hit = p; } return hit && t - hit.t < 1.5 * YEAR ? hit.v : undefined; };
}
/** Mean of the last three years, for the free cash flow that jumps from one year to the next. */
export function threeYears(data: ValuationData, f: Field): (t: number) => number | undefined {
  const ys = (data.years ?? []).filter((y) => y[f] !== undefined);
  return (t) => { const p = ys.filter((y) => ms(y.end) <= t && t - ms(y.end) < 3.6 * YEAR).slice(-3); return p.length === 3 ? p.reduce((s, y) => s + y[f]!, 0) / 3 : undefined; };
}
/** The dividend of a year at any day: as many payments as usual, so that a date moved by a week changes nothing; one-off payments left out. */
export function yearlyDividend(divs: { date: string; amount: number }[], today = new Date()): { at: (day: string) => number | undefined; paid: number } {
  const once = specialDividends(divs, today), usual = divs.filter((d) => !once.has(d.date)).sort((a, b) => a.date.localeCompare(b.date)), cur = today.getFullYear();
  const count = new Map<number, number>();
  for (const d of usual) { const y = Number(d.date.slice(0, 4)); count.set(y, (count.get(y) ?? 0) + 1); }
  const paid = [...count.keys()].filter((y) => y >= cur - YEARS && y < cur).length;
  return { paid, at: (day) => {
    const y = Number(day.slice(0, 4)), n = Math.max(1, count.get(y - 1) ?? count.get(y) ?? 1), last = usual.filter((d) => d.date <= day).slice(-n);
    return last.length === n && ms(day) - ms(last[n - 1].date) < 1.15 * YEAR ? last.reduce((s, d) => s + d.amount, 0) : undefined;
  } };
}

/** The straight line (in logarithm) closest to every close since 2003. */
export function trendOf(daily: Candle[], since = '2003-01-01'): Trend | null {
  const p = daily.filter((c) => c.date >= since && c.close > 0);
  if (p.length < 250) return null;
  const t0 = ms(p[0].date), x = p.map((c) => (ms(c.date) - t0) / YEAR), y = p.map((c) => Math.log(c.close)), n = p.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
  const b = xy / xx, a = my - b * mx, rest = y.reduce((s, v, i) => s + (v - a - b * x[i]) ** 2, 0);
  return { a, b, sd: Math.sqrt(rest / n), from: p[0].date, years: x[n - 1], fit: yy ? 1 - rest / yy : 0, at: (d) => Math.exp(a + (b * (ms(d) - t0)) / YEAR) };
}

/** Median of a daily multiple over the last 10 years; `cover`: the part of those years where it exists and makes sense. */
function multiples(daily: Candle[], at: (t: number, day: string) => number | undefined): { list: number[]; cover: number } {
  const last = daily.at(-1)!, from = ms(last.date) - YEARS * YEAR, list: number[] = [];
  const days = daily.filter((c) => ms(c.date) >= from);
  for (const c of days) { const v = at(ms(c.date), c.date); if (v !== undefined && v > 0) list.push(c.close / v); }
  // About 254 sessions a year: a share listed for three years cannot cover ten.
  return { list, cover: list.length / (YEARS * 254) };
}
const rankOf = (list: number[], now: number) => (list.length ? Math.round((list.filter((v) => v < now).length / list.length) * 100) : null);
const ENOUGH = 0.8, SOME = 0.25;
const short = (cover: number) => `${Math.max(1, Math.round(cover * YEARS))} an${Math.round(cover * YEARS) > 1 ? 's' : ''} de chiffres seulement`;

export const isBank = (d: ValuationData) => /^(Banks|Insurance|Capital Markets|Asset Management|Mortgage)/.test(d.industry ?? '');

export interface PeerPer { name: string; per: number }
/** The usual PER of a share over 10 years, null without enough years. */
export function usualPer(data: ValuationData, daily: Candle[]): number | null {
  if (!daily.length) return null;
  const { list, cover } = multiples(daily, twelveMonths(data, 'eps'));
  return cover >= ENOUGH ? median(list) : null;
}

/** Every mark that has a price, the counted ones first. */
export function marksOf(data: ValuationData, daily: Candle[], divs: { date: string; amount: number }[], peers: PeerPer[] = [], today = new Date()): Mark[] {
  const last = daily.at(-1);
  if (!last) return [];
  const P = last.close, T = ms(last.date), bank = isBank(data), estate = data.sector === 'Real Estate', out: Mark[] = [];
  const eps = twelveMonths(data, 'eps')(T);
  const ratio = (key: MarkKey, name: string, label: string, help: string, unit: string, hist: (t: number) => number | undefined, now: number | undefined, wanted: boolean, off: string, smooth = hist) => {
    if (now === undefined || now <= 0) return;
    const { list, cover } = multiples(daily, hist);
    if (cover < SOME) return;
    const usual = median(list), why = !wanted ? off : cover < ENOUGH ? short(cover) : undefined;
    // The place of today's price among the past: same figure on both sides (three-year mean for the free cash flow).
    const past = smooth === hist ? list : multiples(daily, smooth).list;
    out.push({ key, name, ratio: label, help, calc: `${n1(usual)} × ${n2(now)} ${unit}`, price: usual * now, now: P / now, usual, rank: past.length >= SOME * YEARS * 254 ? rankOf(past, P / now) : null, on: !why, why });
  };
  const ttm = data.ttm?.eps !== undefined;
  ratio('per', 'Bénéfice', 'PER', 'Cours ÷ bénéfice par action. On multiplie le bénéfice par le PER habituel de l’action.', `de bénéfice ${ttm ? 'sur 12 mois' : 'sur la dernière année publiée'}`, twelveMonths(data, 'eps'), eps, true, '');
  ratio('fcf', 'Argent disponible', 'P/FCF', 'Ce qui reste à l’entreprise après ses dépenses et ses investissements (free cash flow), en moyenne sur 3 ans.', '(moyenne sur 3 ans)', twelveMonths(data, 'fcf'), threeYears(data, 'fcf')(T), !bank && !estate, bank ? 'n’a pas de sens pour une banque ou une assurance' : 'peu utile pour l’immobilier', threeYears(data, 'fcf'));
  ratio('ocf', 'Argent encaissé', 'P/OCF', 'Ce que l’activité fait rentrer, avant les investissements (flux de trésorerie d’exploitation).', 'encaissés par action', twelveMonths(data, 'ocf'), twelveMonths(data, 'ocf')(T), !bank, 'n’a pas de sens pour une banque ou une assurance');
  ratio('pb', 'Valeur comptable', 'P/B', 'Ce que possède l’entreprise moins ce qu’elle doit. Surtout utile pour une banque, une assurance ou l’immobilier.', 'de capitaux propres', twelveMonths(data, 'bv'), twelveMonths(data, 'bv')(T), bank || estate, 'surtout utile pour une banque');

  const dv = yearlyDividend(divs, today), div = dv.at(last.date);
  if (div) {
    const { list, cover } = multiples(daily, (_, day) => dv.at(day)), usual = 100 / median(list);
    // Under 1 % a year, the yield says nothing of the price.
    const why = usual < 1 ? 'dividende trop petit pour juger le prix' : cover < ENOUGH || dv.paid < 8 ? 'pas versé chaque année depuis 10 ans' : undefined;
    if (cover >= SOME) out.push({ key: 'div', name: 'Dividende', ratio: 'rendement', help: 'Le prix auquel le dividende actuel rapporterait autant que d’habitude (versements exceptionnels laissés de côté).', calc: `${n2(div)} de dividende ÷ ${n2(usual)}\u00a0%`, price: (div / usual) * 100, now: (div / P) * 100, usual, rank: rankOf(list, P / div), on: !why, why });
  }
  const tr = trendOf(daily);
  if (tr) {
    const v = tr.at(last.date), list = multiples(daily, (_, day) => tr.at(day)).list, year = tr.from.slice(0, 4);
    const why = tr.years < YEARS - 0.1 ? `${Math.floor(tr.years)} an${tr.years >= 2 ? 's' : ''} de cours seulement` : tr.b <= 0 || tr.fit < 0.6 ? 'le cours ne suit pas une droite montante' : undefined;
    out.push({ key: 'trend', name: 'Tendance', ratio: `depuis ${year}`, help: `La droite qui passe au plus près de tous les cours depuis ${year}.`, calc: 'où passe la droite aujourd’hui', price: v, now: P, usual: v, rank: rankOf(list, P / v), on: !why, why });
  }
  if (peers.length > 1 && eps && eps > 0) {
    const usual = median(peers.map((p) => p.per));
    out.push({ key: 'peers', name: 'Concurrents', ratio: 'PER', help: 'Le bénéfice de l’entreprise payé au PER habituel de ses concurrents, sur 10 ans.', calc: `${n1(usual)} × ${n2(eps)} de bénéfice · ${peers.map((p) => `${p.name} ${n1(p.per)}`).join(', ')}`, price: usual * eps, now: P / eps, usual, rank: null, on: false, why: 'concurrents choisis par l’appli : à toi de juger s’ils se ressemblent' });
  }
  return [...out.filter((m) => m.on), ...out.filter((m) => !m.on)];
}

export type State = 'none' | 'high' | 'low' | 'usual' | 'split';
export interface Position { state: State; lo: number; hi: number; mid: number; word: string; why: string; count: number }
const pct = (x: number) => `${Math.round(x)}\u00a0%`;
/** « 1 repère la dit pas chère, 2 la disent à un prix normal »: how today's price ranks on each mark over ten years. Empty when none has a rank. */
export function splitOf(on: Mark[]): string {
  const ranked = on.filter((m) => m.rank !== null), words = ['pas chère', 'à un prix normal', 'chère'];
  const parts = words.flatMap((w, k) => { const n = ranked.filter((m) => third(m.rank!) === k).length; return n ? [`${n} repère${n > 1 ? 's' : ''} la ${n > 1 ? 'disent' : 'dit'} ${w}`] : []; });
  return parts.map((x, i) => (i ? x.replace(/ repères?/, '') : x)).join(', ');
}
/** Beyond every mark, « dear » or « cheap » is said only when most marks say so over ten years; else only that the price is off its usual range. */
const most = (on: Mark[], k: 0 | 2) => { const r = on.filter((m) => m.rank !== null); return r.filter((m) => third(m.rank!) === k).length * 2 > r.length; };

/** Where the price stands against the usual prices of the marks counted; at least two of them. */
export function positionOf(price: number, on: Mark[]): Position {
  const v = on.map((m) => m.price), n = v.length;
  if (n < 2) return { state: 'none', lo: NaN, hi: NaN, mid: NaN, count: n, word: 'Pas assez de repères', why: 'il faut au moins 2 repères pour situer le prix' };
  const lo = Math.min(...v), hi = Math.max(...v), mid = median(v), by = `d’après ${n} repères`;
  // Within 3 % of an edge, the price is at the edge: calling it dear or cheap would be more than the figures can say.
  if (price > hi * 1.03) return { state: 'high', lo, hi, mid, count: n, word: most(on, 2) ? 'Plutôt chère' : `${price <= hi * 1.1 ? 'Un peu au' : 'Au'}-dessus de son prix habituel`, why: `${pct(Math.max(1, (price / hi - 1) * 100))} au-dessus de son prix habituel, ${by}` };
  if (price < lo * 0.97) return { state: 'low', lo, hi, mid, count: n, word: most(on, 0) ? 'Plutôt bon marché' : `${price >= lo * 0.9 ? 'Un peu sous' : 'Sous'} son prix habituel`, why: `${pct(Math.max(1, (1 - price / lo) * 100))} sous son prix habituel, ${by}` };
  // Marks that go from one to more than two say nothing together: not « usual », only « they disagree ».
  if (hi > lo * 2) return { state: 'split', lo, hi, mid, count: n, word: 'Repères partagés', why: `les ${n} repères ne sont pas d’accord sur son prix habituel` };
  return { state: 'usual', lo, hi, mid, count: n, word: 'À son prix habituel', why: `${price >= hi * 0.97 ? 'tout en haut de' : price <= lo * 1.03 ? 'tout en bas de' : 'dans'} sa fourchette habituelle, ${by}` };
}
/** 0 cheap, 1 usual, 2 expensive: the quarter of the days when it was cheapest, the half in the middle, the quarter when it was dearest. */
export const third = (rank: number): 0 | 1 | 2 => (rank < 25 ? 0 : rank < 75 ? 1 : 2);

/* ---------- The simulator ---------- */

export interface Plan { goal: number; growth: number; exit: number; years: number; payout: number }
/** The most to pay today for the goal: the dividends received, then the sale at the chosen PER, all brought back to today. */
export function worthOf(eps: number, p: Plan): number {
  const g = p.growth / 100, r = p.goal / 100;
  let s = 0;
  for (let t = 1; t <= p.years; t++) s += (eps * (1 + g) ** t * (p.payout / 100)) / (1 + r) ** t;
  return s + (eps * (1 + g) ** p.years * p.exit) / (1 + r) ** p.years;
}
function solve(f: (x: number) => number, a: number, b: number): number | null {
  const s = Math.sign(f(a));
  if (s === Math.sign(f(b))) return null;
  for (let i = 0; i < 80; i++) { const c = (a + b) / 2; if (Math.sign(f(c)) === s) a = c; else b = c; }
  return a;
}
/** Yearly return if the plan comes true from this price; null out of reach. */
export const returnAt = (eps: number, p: Plan, price: number) => solve((goal) => worthOf(eps, { ...p, goal }) - price, -60, 100);
/** The growth of the profit the goal needs at this price. */
export const growthFor = (eps: number, p: Plan, price: number) => solve((growth) => worthOf(eps, { ...p, growth }) - price, -50, 100);
/** The growth of the free cash flow, for 10 years then 2.5 % a year, that this price takes for granted. */
export function impliedGrowth(fcf: number, goal: number, price: number): number | null {
  const r = goal / 100;
  if (fcf <= 0 || r <= 0.03) return null;
  return solve((x) => { const g = x / 100; let s = 0; for (let t = 1; t <= 10; t++) s += fcf * ((1 + g) / (1 + r)) ** t; return s + (fcf * (1 + g) ** 10 * 1.025) / (r - 0.025) / (1 + r) ** 10 - price; }, -40, 200);
}
/** Yearly growth of a figure between its first and last years (at most 10 years apart, at least 3), both above zero. */
export function growthOf(data: ValuationData, f: Field, back = YEARS): { pct: number; from: string; to: string } | null {
  const ys = (data.years ?? []).filter((y) => y[f] !== undefined), last = ys.at(-1);
  if (!last) return null;
  const first = ys.find((y) => (ms(last.end) - ms(y.end)) / YEAR < back + 0.2), n = first ? Math.round((ms(last.end) - ms(first.end)) / YEAR) : 0;
  if (!first || n < 3 || first[f]! <= 0 || last[f]! <= 0) return null;
  return { pct: ((last[f]! / first[f]!) ** (1 / n) - 1) * 100, from: first.end.slice(0, 4), to: last.end.slice(0, 4) };
}
/** The same between the mean of the first three years and of the last three: the free cash flow jumps too much from one year to the next. */
export function steadyGrowth(data: ValuationData, f: Field): { pct: number; from: string; to: string } | null {
  const ys = (data.years ?? []).filter((y) => y[f] !== undefined).slice(-YEARS - 1), n = ys.length - 3;
  if (n < 5 || (ms(ys[ys.length - 1].end) - ms(ys[0].end)) / YEAR > ys.length - 0.8) return null;
  const mean = (l: ValueYear[]) => l.reduce((s, y) => s + y[f]!, 0) / 3, a = mean(ys.slice(0, 3)), b = mean(ys.slice(-3)), y = (x: ValueYear) => x.end.slice(0, 4);
  return a > 0 && b > 0 ? { pct: ((b / a) ** (1 / n) - 1) * 100, from: `${y(ys[0])}-${y(ys[2])}`, to: `${y(ys[ys.length - 3])}-${y(ys[ys.length - 1])}` } : null;
}
/**
 * Where the simulator starts, out of caution. Growth: the past one, at most 8 % a year (on 100 large companies, those that had grown
 * 12 to 20 % a year for five years then grew 5 to 9 %). Sale: never dearer than today nor than usual, at a PER of 30 at most.
 */
export const MAX_GROWTH = 8, MAX_EXIT = 30;
/** The PER at the sale, rounded down to the half: never above the one paid. */
export const soldAt = (usual: number, paid: number) => Math.floor(Math.min(MAX_EXIT, Math.max(5, Math.min(usual, paid))) * 2) / 2;
export function startPlan(data: ValuationData, usual: number, now: number, eps: number, div: number): Plan {
  const g = growthOf(data, 'eps')?.pct ?? 5;
  return { goal: 10, growth: Math.round(Math.max(0, Math.min(MAX_GROWTH, g)) * 10) / 10, exit: soldAt(usual, now), years: 5, payout: Math.round(Math.max(0, Math.min(100, (div / eps) * 100))) };
}
