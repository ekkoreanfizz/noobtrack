import type { Candle } from '@/priceStats';

/**
 * Health of a company from its annual figures (official reports, `/api/entreprise`), by fixed rules (no AI, no advice):
 * PER now and in the past, debt in years of operating cash profit, Piotroski’s 9 tests, Altman’s score, strong and weak points.
 */
export interface YearFigures {
  end: string;
  /** Year end of the report the profit per share comes from (a later report counts it again after a split). */
  epsFrom?: string;
  revenue?: number; grossProfit?: number; opIncome?: number; netIncome?: number; profit?: number;
  assets?: number; equity?: number; currentAssets?: number; currentLiabilities?: number; liabilities?: number; noncurrentLiabilities?: number;
  cash?: number; cfo?: number; eps?: number; debtLong?: number; debtShort?: number; leaseLong?: number; leaseShort?: number; retained?: number; da?: number;
}
export interface CompanyData { lei: string | null; name?: string | null; currency?: string | null; years?: YearFigures[]; reports?: { end: string; url: string }[]; reason?: string; /** A report did not answer. */ partial?: boolean }
export interface Test { label: string; hint: string; ok: boolean | null }

const n = (x: number | undefined): x is number => typeof x === 'number' && Number.isFinite(x);
const div = (a: number | undefined, b: number | undefined) => (n(a) && n(b) && b !== 0 ? a / b : undefined);
/** Borrowings (bank loans and bonds, leases included), what is owed after the cash. Nothing without the long-term part: a short part alone would look like « no debt ». */
export const debtOf = (y: YearFigures) => (n(y.debtLong) ? y.debtLong + (y.debtShort ?? 0) + (y.leaseLong ?? 0) + (y.leaseShort ?? 0) : undefined);
export const netDebtOf = (y: YearFigures) => { const d = debtOf(y); return n(d) ? d - (y.cash ?? 0) : undefined; };
export const marginOf = (y: YearFigures) => div(y.opIncome, y.revenue);
const liabilitiesOf = (y: YearFigures) => y.liabilities ?? (n(y.noncurrentLiabilities) && n(y.currentLiabilities) ? y.noncurrentLiabilities + y.currentLiabilities : n(y.assets) && n(y.equity) ? y.assets - y.equity : undefined);
/** Shares in issue, from the profit and the profit per share. */
export const sharesOf = (y: YearFigures) => { const s = div(y.netIncome, y.eps); return n(s) && s > 0 ? s : undefined; };

/** Years of operating cash profit (operating profit + depreciation) to repay the net debt; ≤ 0 = more cash than debt. */
export function debtYears(y: YearFigures): number | undefined {
  const nd = netDebtOf(y), ebitda = n(y.opIncome) ? y.opIncome + (y.da ?? 0) : undefined;
  if (!n(nd) || !n(ebitda) || ebitda <= 0) return undefined;
  return Math.max(0, nd / ebitda);
}

/** Piotroski’s 9 tests on the last two years; a test without the figures it needs is `null` (not counted). */
export function piotroski(cur: YearFigures, prev: YearFigures): { score: number; out: number; tests: Test[] } {
  const roa = (y: YearFigures) => div(y.netIncome, y.assets);
  const lev = (y: YearFigures) => div(y.debtLong, y.assets);
  const cr = (y: YearFigures) => div(y.currentAssets, y.currentLiabilities);
  const gm = (y: YearFigures) => div(y.grossProfit, y.revenue) ?? marginOf(y);
  const turn = (y: YearFigures) => div(y.revenue, y.assets);
  const cmp = (a: number | undefined, b: number | undefined, f: (a: number, b: number) => boolean) => (n(a) && n(b) ? f(a, b) : null);
  const sa = sharesOf(cur), sb = sharesOf(prev);
  const tests: Test[] = [
    { label: 'Bénéfice positif', hint: 'Le bénéfice de la dernière année est au-dessus de zéro.', ok: n(cur.netIncome) ? cur.netIncome > 0 : null },
    { label: 'Argent réellement gagné positif', hint: 'L’argent encaissé par l’activité (flux de trésorerie d’exploitation) est au-dessus de zéro.', ok: n(cur.cfo) ? cur.cfo > 0 : null },
    { label: 'Rentabilité en hausse sur 1 an', hint: 'Bénéfice ÷ total du bilan plus élevé que l’année d’avant.', ok: cmp(roa(cur), roa(prev), (a, b) => a > b) },
    { label: 'Argent gagné > bénéfice comptable', hint: 'L’argent encaissé dépasse le bénéfice : le bénéfice n’est pas qu’une écriture.', ok: cmp(cur.cfo, cur.netIncome, (a, b) => a > b) },
    { label: 'Dette en baisse', hint: 'Dettes à plus d’un an ÷ total du bilan plus bas que l’année d’avant.', ok: cmp(lev(cur), lev(prev), (a, b) => a < b) },
    { label: 'Peut payer ses dettes à court terme', hint: 'Ce qu’elle a à moins d’un an ÷ ce qu’elle doit à moins d’un an : en hausse sur 1 an.', ok: cmp(cr(cur), cr(prev), (a, b) => a > b) },
    { label: 'Pas de nouvelles actions créées', hint: 'Nombre d’actions (bénéfice ÷ bénéfice par action) pas plus haut de 2 % que l’année d’avant.', ok: cmp(sa, sb, (a, b) => a <= b * 1.02) },
    { label: 'Marge en hausse', hint: n(cur.grossProfit) ? 'Marge brute plus haute que l’année d’avant.' : 'Marge d’exploitation plus haute que l’année d’avant (la marge brute n’est pas publiée).', ok: cmp(gm(cur), gm(prev), (a, b) => a > b) },
    { label: 'Ventes plus efficaces (CA ÷ actifs)', hint: 'Chiffre d’affaires ÷ total du bilan plus élevé que l’année d’avant.', ok: cmp(turn(cur), turn(prev), (a, b) => a > b) },
  ];
  return { score: tests.filter((t) => t.ok).length, out: tests.filter((t) => t.ok !== null).length, tests };
}

/** Altman’s Z (1968 version); needs the retained earnings, often not published apart in European reports. */
export function altman(y: YearFigures, marketCap: number | undefined): number | undefined {
  const tl = liabilitiesOf(y);
  if (![y.assets, y.currentAssets, y.currentLiabilities, y.retained, y.opIncome, y.revenue, tl, marketCap].every(n) || !y.assets) return undefined;
  const ta = y.assets!;
  return 1.2 * (y.currentAssets! - y.currentLiabilities!) / ta + 1.4 * y.retained! / ta + 3.3 * y.opIncome! / ta + 0.6 * marketCap! / tl! + y.revenue! / ta;
}

/**
 * The profits per share counted in today's shares, as the prices of Yahoo are: a split or free shares after the report
 * (published about 75 days after the year end) divide them.
 */
export function afterSplits(years: YearFigures[], splits: { date: string; from: number; to: number }[]): YearFigures[] {
  return years.map((y) => {
    if (!n(y.eps)) return y;
    const out = new Date(Date.parse(`${y.epsFrom ?? y.end}T12:00:00Z`) + 75 * 864e5).toISOString().slice(0, 10);
    const k = splits.filter((s) => s.date > out && s.from > 0 && s.to > 0).reduce((p, s) => (p * s.to) / s.from, 1);
    return k === 1 ? y : { ...y, eps: y.eps / k };
  });
}

/** PER of each year: mean close of the financial year ÷ that year’s profit per share (both in the listing currency). */
export function perHistory(years: YearFigures[], candles: Candle[]): { end: string; per: number }[] {
  const out: { end: string; per: number }[] = [];
  for (const y of years) {
    if (!n(y.eps) || y.eps <= 0) continue;
    const from = `${Number(y.end.slice(0, 4)) - 1}${y.end.slice(4)}`;
    const pts = candles.filter((c) => c.date > from && c.date <= y.end);
    if (pts.length < 150) continue;
    out.push({ end: y.end, per: pts.reduce((s, c) => s + c.close, 0) / pts.length / y.eps });
  }
  return out;
}
export const per = (price: number, y: YearFigures | undefined) => (y && n(y.eps) && y.eps > 0 ? price / y.eps : undefined);
