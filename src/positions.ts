import type { AppState, BrokerOrder } from '@/types';
import { cashEur } from '@/fx';

/**
 * Single source of truth for positions: they are rebuilt from the orders
 * (quantity, average cost including fees and TTF); `holdings` only carries
 * per-line metadata (latest price, sectors, regions, ISIN, display order).
 * Every page (Dashboard, Investissements, daily history) must use this.
 */
export interface ComputedPosition {
  ticker: string;
  name: string;
  isin?: string;
  envelopeId: string;
  qty: number;
  avgCost: number;
  price: number;
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number;
  weight: number;
  sectors: string[];
  regions: string[];
  sortOrder: number | null;
  /** Lines quoted in dollars. */
  currency?: 'USD';
  /** Average purchase price and current price in dollars. */
  avgCostCcy?: number;
  priceCcy?: number;
  /** Part of the gain (in euros) due to the dollar's move since purchase. */
  fxEffect?: number;
  /** Internal: dollar cost and euro cost without fees, to split the gain. */
  costCcy?: number;
  costEurNet?: number;
}

/**
 * Orders oldest first, a purchase before a sale on the same day. The app stores them newest first
 * (order panel, DCA): read in that order, a sale came before its purchase and made a wrong PRU.
 */
export function chronological<T extends { date: string; side: string }>(orders: T[]): T[] {
  return orders.map((o, i) => ({ o, i })).sort((a, b) => a.o.date.localeCompare(b.o.date) || (a.o.side === b.o.side ? 0 : a.o.side === 'buy' ? -1 : 1) || a.i - b.i).map((x) => x.o);
}

export function computePositions(state: Pick<AppState, 'brokerOrders' | 'holdings'>): ComputedPosition[] {
  const map = new Map<string, ComputedPosition>();

  for (const o of chronological(state.brokerOrders ?? [])) {
    if (o.ticker === 'DEPOT' || o.ticker === 'DCA') continue;
    const key = `${o.ticker}__${o.envelopeId}`;
    let pos = map.get(key);
    if (!pos) {
      pos = { ticker: o.ticker, name: o.name, isin: o.isin, envelopeId: o.envelopeId, qty: 0, avgCost: 0, price: 0, value: 0, cost: 0, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null };
      map.set(key, pos);
    }

    if (o.side === 'buy') {
      const newQty = pos.qty + o.qty;
      const newCost = pos.cost + o.qty * o.price + o.fees + (o.ttf || 0);
      pos.avgCost = newQty > 0 ? newCost / newQty : 0;
      pos.qty = newQty;
      pos.cost = newCost;
      if (o.currency === 'USD' && o.priceCcy) {
        pos.currency = 'USD';
        pos.costCcy = (pos.costCcy ?? 0) + o.qty * o.priceCcy;
        pos.costEurNet = (pos.costEurNet ?? 0) + o.qty * o.price;
      }
    } else {
      const before = pos.qty;
      pos.qty -= o.qty;
      pos.cost = pos.qty > 0 ? pos.avgCost * pos.qty : 0;
      if (pos.currency === 'USD' && before > 0) {
        const keep = Math.max(0, pos.qty) / before;
        pos.costCcy = (pos.costCcy ?? 0) * keep;
        pos.costEurNet = (pos.costEurNet ?? 0) * keep;
      }
    }
  }

  // Apply live prices from holdings (which store the latest price)
  for (const h of state.holdings) {
    for (const pos of map.values()) {
      if (pos.ticker === h.ticker && pos.envelopeId === h.envelopeId) {
        pos.price = h.price || pos.avgCost;
        pos.sectors = h.sectors;
        pos.regions = h.regions ?? [];
        pos.sortOrder = h.sortOrder ?? null;
        if (h.isin) pos.isin = h.isin;
        if (h.currency === 'USD' && h.priceCcy) pos.priceCcy = h.priceCcy;
      }
    }
  }
  // Fallback: if no holding price, use avgCost
  for (const pos of map.values()) {
    if (pos.price === 0) pos.price = pos.avgCost;
  }

  const totalValue = Array.from(map.values()).reduce((s, p) => s + Math.max(0, p.qty) * p.price, 0) || 1;
  for (const pos of map.values()) {
    pos.value = Math.max(0, pos.qty) * pos.price;
    pos.pnl = pos.value - pos.cost;
    pos.pnlPct = pos.cost > 0 ? (pos.pnl / pos.cost) * 100 : 0;
    pos.weight = (pos.value / totalValue) * 100;
    if (pos.currency === 'USD' && pos.costCcy && pos.costEurNet && pos.qty > 0) {
      pos.avgCostCcy = pos.costCcy / pos.qty;
      const priceCcy = pos.priceCcy ?? pos.avgCostCcy;
      pos.priceCcy = priceCcy;
      // Value converted at the purchase rate (weighted) vs at today's rate.
      const atBuyRate = (pos.qty * priceCcy) * (pos.costEurNet / pos.costCcy);
      pos.fxEffect = pos.value - atBuyRate;
    }
  }

  return Array.from(map.values()).filter((p) => p.qty > 0.0001);
}

/** Totals over all brokerage envelopes: market value, cost basis, latent gain, cash. */
export function portfolioTotals(state: Pick<AppState, 'brokerOrders' | 'holdings' | 'brokerEnvelopes'>) {
  const positions = computePositions(state);
  const stocksValue = positions.reduce((s, p) => s + p.value, 0);
  const stocksCost = positions.reduce((s, p) => s + p.cost, 0);
  const totalCash = (state.brokerEnvelopes ?? []).reduce((s, e) => s + cashEur(e), 0);
  const pnl = stocksValue - stocksCost;
  return { positions, stocksValue, stocksCost, totalCash, totalValue: stocksValue + totalCash, pnl, pnlPct: stocksCost > 0 ? (pnl / stocksCost) * 100 : 0 };
}

/**
 * Effect of an order on its account's cash, in the account's currency
 * (dollars for an order in dollars: fees are stored in euros and converted at the order's rate).
 */
export function orderCashDelta(o: BrokerOrder): number {
  if (o.initial) return 0;
  const usd = o.currency === 'USD' && o.priceCcy !== undefined && (o.fxRate ?? 0) > 0;
  const unit = usd ? o.priceCcy! : o.price;
  const k = usd ? o.fxRate! : 1;
  if (o.ticker === 'DEPOT' || o.ticker === 'DCA') return (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * unit;
  if (o.side === 'buy') return -(o.qty * unit + (o.fees + (o.ttf || 0)) * k);
  return o.qty * unit - o.fees * k;
}
