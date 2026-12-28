import type { AppState, BrokerOrder } from '@/types';
import { chronological } from '@/positions';
import { dividendEur } from '@/returnRate';

/**
 * What a sale brought, all in: the shares sold against their average cost, plus their part of the dividends received.
 * Everything a line holds (cost, average purchase day, dividends, the same money in a fund) is a pool that a sale takes
 * its share of, like the average cost.
 */
export interface SaleRecap {
  order: BrokerOrder;
  /** Orders of the line since it was last empty, up to this sale. */
  orders: BrokerOrder[];
  cost: number; proceeds: number; gain: number; dividends: number;
  /** Fees and purchase tax of the shares sold, already inside `gain`. */
  fees: number;
  total: number; totalPct: number;
  /** Undefined when a purchase date is unknown (line entered as already held). */
  days?: number;
  /** % per year, for a line held a year or more. */
  yearly: number | null;
  /** Gain in % of the same money put in the fund on the same days; null when its price is unknown. */
  fundPct: number | null;
  /** Shares still held after the sale. */
  left: number;
}

const dayNo = (iso: string) => Date.parse(iso.slice(0, 10)) / 864e5;

export function saleRecap(state: Pick<AppState, 'brokerOrders' | 'brokerEnvelopes' | 'dividends'>, saleId: string, fundOn?: (day: string) => number | undefined): SaleRecap | null {
  const sale = (state.brokerOrders ?? []).find((o) => o.id === saleId && o.side === 'sell');
  if (!sale) return null;
  const same = <T extends { ticker: string; envelopeId: string }>(x: T) => x.ticker === sale.ticker && x.envelopeId === sale.envelopeId;
  // A dividend belongs to the shares held the day before the price lost it.
  const divs = (state.dividends ?? []).filter(same).map((d) => ({ date: (d.exDate ?? d.date).slice(0, 10), amount: dividendEur(d, state.brokerEnvelopes) })).sort((a, b) => a.date.localeCompare(b.date));
  let qty = 0, cost = 0, day = 0, div = 0, fees = 0, units = 0, i = 0, orders: BrokerOrder[] = [];
  for (const o of chronological(state.brokerOrders.filter(same))) {
    const at = o.date.slice(0, 10);
    for (; i < divs.length && divs[i].date <= at; i++) if (qty > 1e-9) div += divs[i].amount;
    if (o.side === 'buy') {
      if (qty <= 1e-9) { qty = cost = day = div = fees = units = 0; orders = []; }
      const extra = o.fees + (o.ttf || 0), paid = o.qty * o.price + extra, px = fundOn?.(at);
      day = cost + paid > 0 ? (day * cost + (o.initial ? NaN : dayNo(at)) * paid) / (cost + paid) : dayNo(at);
      qty += o.qty; cost += paid; fees += extra; units += px && !o.initial ? paid / px : NaN;
      orders.push(o);
      continue;
    }
    if (qty <= 1e-9) continue;
    const part = Math.min(1, o.qty / qty), sold = Math.min(o.qty, qty);
    orders.push(o);
    if (o.id === sale.id) {
      const c = cost * part, proceeds = sold * o.price - o.fees, dividends = div * part, total = proceeds + dividends - c;
      const days = Number.isFinite(day) ? dayNo(at) - day : undefined, px = fundOn?.(at), fund = px ? units * part * px : NaN;
      return {
        order: o, orders, cost: c, proceeds, gain: proceeds - c, dividends, fees: fees * part + o.fees, total, totalPct: c > 0 ? (total / c) * 100 : 0, days,
        yearly: days !== undefined && days >= 365 && c > 0 && c + total > 0 ? (((c + total) / c) ** (365.25 / days) - 1) * 100 : null,
        fundPct: Number.isFinite(fund) && c > 0 ? (fund / c - 1) * 100 : null, left: Math.max(0, qty - sold),
      };
    }
    qty -= sold; cost *= 1 - part; div *= 1 - part; fees *= 1 - part; units *= 1 - part;
  }
  return null;
}
