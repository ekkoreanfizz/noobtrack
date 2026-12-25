import type { AppState, BrokerOrder, Snapshot } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import type { Candle } from '@/priceStats';
import type { Rates } from '@/rates';
import { computeBilan, type Bilan } from '@/bilan';
import { trackingStart } from '@/netWorthPeriod';
import { placementTax } from '@/placementTax';
import { chronological } from '@/positions';
import { cleanName } from '@/recap';

/** « Mon année »: what happened over a year, from the days recorded and the dated entries. */
export interface YearStory {
  bilan: Bilan;
  /** Days of the year recorded, first days of typing left out. */
  curve: { date: string; value: number }[];
  /** Month whose net worth rose most, when at least 3 months can be compared. */
  bestMonth: { month: number; change: number } | null;
  employee: number | null;
  /** Amount put aside over 12 months at the same pace (null under 3 months followed), rounded to 100. */
  pace: number | null;
}

const dayBefore = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

/** Year shown first: last year's until the end of March, if the app has it. */
export function storyYear(years: number[], today = new Date()): number {
  const y = today.getFullYear();
  return today.getMonth() < 3 && years.includes(y - 1) ? y - 1 : y;
}

export function yearStory(state: AppState, snaps: NetWorthSnapshot[], pf: Snapshot[], year: number, today = new Date()): YearStory {
  // The accounts are typed in over the first days: those jumps are not part of the year.
  const start = trackingStart(snaps, pf);
  const kept = snaps.filter((s) => s.date >= start);
  const bilan = computeBilan(state, kept, year, null, today, pf);
  const inYear = kept.filter((s) => s.date >= bilan.from && s.date <= bilan.to);
  const before = kept.filter((s) => s.date < bilan.from).at(-1);
  const curve = [...(before ? [before] : []), ...inYear].map((s) => ({ date: s.date, value: s.total }));
  const known = (bilan.months ?? []).map((m, month) => ({ month, change: m.change })).filter((m): m is { month: number; change: number } => m.change !== null);
  const top = [...known].sort((a, b) => b.change - a.change)[0];
  const employee = bilan.posts.find((p) => p.key === 'employeeSavings');
  const firstMonth = Number((bilan.savedFrom ?? bilan.from).slice(5, 7)), lastMonth = Number(bilan.to.slice(5, 7));
  const months = lastMonth - firstMonth + 1;
  return {
    bilan, curve,
    bestMonth: known.length >= 3 && top.change > 0 ? top : null,
    employee: employee ? employee.end - employee.start : null,
    pace: bilan.change !== null && months >= 3 && bilan.saved > 0 ? Math.round((bilan.saved / months) * 12 / 100) * 100 : null,
  };
}

export interface YearLine { ticker: string; name: string; pct: number; /** First day counted. */ since: string }

const closeAt = (pts: Candle[] | undefined, d: string) => { let c: number | null = null; for (const p of pts ?? []) { if (p.date > d) break; c = p.close; } return c; };
const cash = (o: BrokerOrder) => o.ticker === 'DEPOT' || o.ticker === 'DCA';

/**
 * What each line did over the year, purchases and sales of the year included (dividends left out), best first.
 * A line held on January 1st starts from its price that day; one bought since, from what was paid; one already held
 * when it was added to the app, from its price on that day. A line without a reliable price is left out.
 */
export function yearLines(state: Pick<AppState, 'brokerOrders'>, candles: Record<string, Candle[] | undefined>, from: string, to: string): YearLine[] {
  const byTicker = new Map<string, BrokerOrder[]>();
  for (const o of chronological(state.brokerOrders.filter((x) => !cash(x) && x.qty > 0 && x.date.slice(0, 10) <= to))) byTicker.set(o.ticker, [...(byTicker.get(o.ticker) ?? []), o]);
  const out: YearLine[] = [];
  for (const [ticker, orders] of byTicker) {
    const pts = candles[ticker];
    // In the currency the line is quoted in, like its closes.
    const px = (o: BrokerOrder) => (o.currency === 'USD' && o.priceCcy ? o.priceCcy : o.price);
    const costs = (o: BrokerOrder) => (o.fees + (o.ttf || 0)) * (o.currency === 'USD' && o.priceCcy ? o.fxRate || 1 : 1);
    // A close far from the price paid that day: split, other currency or other share.
    if (orders.some((o) => { const c = !o.initial && closeAt(pts, o.date.slice(0, 10)); return !!c && Math.abs(c / px(o) - 1) > 0.4; })) continue;
    let startQty = 0, qty = 0, paid = 0, received = 0, since = '', ok = true;
    for (const o of orders) {
      const d = o.date.slice(0, 10), sign = o.side === 'buy' ? 1 : -1;
      if (o.side === 'sell' && o.qty > qty + 1e-6) { ok = false; break; }
      qty += sign * o.qty;
      if (d < from) { startQty = qty; continue; }
      if (!since) since = d;
      if (o.side === 'sell') received += o.qty * px(o) - costs(o);
      else if (o.initial) { const c = closeAt(pts, d); if (c === null) { ok = false; break; } paid += o.qty * c; }
      else paid += o.qty * px(o) + costs(o);
    }
    if (!ok || (startQty < 1e-6 && !since)) continue;
    const c0 = startQty > 1e-6 ? closeAt(pts, dayBefore(from)) : 0, c1 = qty > 1e-6 ? closeAt(pts, to) : 0;
    if (c0 === null || c1 === null) continue;
    const base = startQty * c0 + paid;
    if (base <= 0) continue;
    out.push({ ticker, name: cleanName(orders[orders.length - 1].name), pct: ((qty * c1 + received) / base - 1) * 100, since: startQty > 1e-6 ? from : since });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

export interface NextItem { label: string; value: string }
const pct = (v: number) => `${String(+v.toFixed(1)).replace('.', ',')}\u00a0%`;
const eur = (v: number) => `${Math.round(v).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')}\u00a0€`;
const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');

/** What is already known of the year after. */
export function nextYear(state: AppState, story: YearStory, rates: Rates, couple: boolean, year: number, today = new Date()): NextItem[] {
  const end = new Date(year, 11, 31, 12), tax = placementTax(state, rates, couple, today < end ? today : end), ps = rates.prelevementsSociaux;
  const out: NextItem[] = [];
  if (story.pace) out.push({ label: `Au même rythme, mis de côté en ${year + 1}`, value: `environ ${eur(story.pace)}` });
  if (tax.sales && tax.sales.tax >= 1) out.push({ label: `Impôt sur tes ventes de ${year} (compte-titres), à prévoir en ${year + 1}`, value: `environ ${eur(tax.sales.tax)}` });
  for (const r of tax.rows) {
    if (!r.betterOn || r.betterOn < today.toISOString().slice(0, 10)) continue;
    if (r.kind === 'Assurance Vie') out.push({ label: `${r.name} aura 8 ans le ${longDate(r.betterOn)}`, value: 'impôt allégé sur les gains retirés' });
    else out.push({ label: `Ton ${r.name} aura 5 ans le ${longDate(r.betterOn)}`, value: `${pct(ps.general)} sur les gains au lieu de ${pct(ps.pfuImpot + ps.general)}` });
  }
  return out;
}
