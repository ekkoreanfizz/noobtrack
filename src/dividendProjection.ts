import type { LineDividend } from '@/dividendStats';

export interface DivProjectionOptions {
  /** Saved each year, in euros, and the share of it put into the lines paying a dividend. */
  saving: number; sharePct: number;
  /** Yearly rise of the dividend per share and of the price, in %. */
  divGrowth: number; priceGrowth: number;
  years: number; reinvest: boolean;
}
export interface DivProjection {
  rows: Record<string, number>[];
  perLine: { key: string; name: string; today: number; final: number; qtyStart: number; qtyEnd: number; invested: number }[];
  today: number; final: number; cumulative: number; invested: number;
  /** Per year, after that year: value of the lines, money put in so far, dividends received so far. */
  byYear: { year: number; value: number; invested: number; cumulative: number }[];
}

/**
 * Dividends year after year, from today's lines that pay one. Each year: the money put in is shared out
 * by the current value of the lines and buys shares at their price; the dividend is paid on the shares
 * held (net of tax outside a PEA, when reinvested); then the dividend per share and the price rise by
 * their rates. Dividends shown before tax.
 */
export function projectDividends(lines: LineDividend[], o: DivProjectionOptions, startYear: number): DivProjection {
  const ls = lines.filter((l) => l.perShare12 > 0 && l.price > 0 && l.qty > 0).map((l) => ({ l, q: l.qty, p: l.price, d: l.perShare12, inv: 0 }));
  const yearly = Math.max(0, o.saving) * Math.min(100, Math.max(0, o.sharePct)) / 100;
  const rows: Record<string, number>[] = [];
  const byYear: DivProjection['byYear'] = [];
  let cumulative = 0, invested = 0;
  for (let t = 1; t <= o.years; t++) {
    const total = ls.reduce((s, x) => s + x.q * x.p, 0);
    const row: Record<string, number> = { year: startYear + t };
    for (const x of ls) {
      const put = total > 0 ? yearly * (x.q * x.p) / total : yearly / ls.length;
      x.q += put / x.p; x.inv += put; invested += put;
      const div = x.q * x.d;
      row[x.l.key] = +div.toFixed(2);
      cumulative += div;
      if (o.reinvest) x.q += (div * x.l.netFactor) / x.p;
      x.d *= 1 + o.divGrowth / 100;
      x.p *= 1 + o.priceGrowth / 100;
    }
    rows.push(row);
    byYear.push({ year: startYear + t, value: ls.reduce((s2, x) => s2 + x.q * x.p, 0), invested, cumulative });
  }
  const last = rows[rows.length - 1] ?? {};
  const perLine = ls.map((x) => ({ key: x.l.key, name: x.l.name, today: x.l.qty * x.l.perShare12, final: last[x.l.key] ?? 0, qtyStart: x.l.qty, qtyEnd: x.q, invested: x.inv }))
    .sort((a, b) => b.final - a.final);
  return { rows, perLine, today: perLine.reduce((s, x) => s + x.today, 0), final: perLine.reduce((s, x) => s + x.final, 0), cumulative, invested, byYear };
}
