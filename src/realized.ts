import type { AppState } from '@/types';

/**
 * Gains made when selling (« plus-values réalisées »): each sale, in date order, against the average cost
 * of the line at that moment (fees and TTF of the purchases included, fees of the sale taken off).
 * The latent gain only counts the lines still held: without this, a line sold with a gain vanishes.
 */
export interface RealizedLine { key: string; envelopeId: string; ticker: string; name: string; gain: number; lastSale: string; sold: number; held: boolean }

export function realizedGains(state: Pick<AppState, 'brokerOrders'>, year?: number): { lines: RealizedLine[]; total: number } {
  const book = new Map<string, { qty: number; cost: number }>();
  const out = new Map<string, RealizedLine>();
  const orders = [...(state.brokerOrders ?? [])].filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA')
    .map((o, i) => ({ o, i })).sort((a, b) => a.o.date.localeCompare(b.o.date) || a.i - b.i).map((x) => x.o);
  for (const o of orders) {
    const key = `${o.envelopeId}|${o.ticker}`;
    const b = book.get(key) ?? { qty: 0, cost: 0 };
    if (o.side === 'buy') { b.qty += o.qty; b.cost += o.qty * o.price + o.fees + (o.ttf || 0); }
    else if (b.qty > 0) {
      const q = Math.min(o.qty, b.qty);
      const avg = b.cost / b.qty;
      const gain = q * o.price - o.fees - q * avg;
      b.qty -= q; b.cost = b.qty > 1e-9 ? avg * b.qty : 0;
      if (year === undefined || o.date.startsWith(String(year))) {
        const r = out.get(key) ?? { key, envelopeId: o.envelopeId, ticker: o.ticker, name: o.name, gain: 0, lastSale: o.date, sold: 0, held: false };
        r.gain += gain; r.sold += q * o.price; r.lastSale = o.date;
        out.set(key, r);
      }
    }
    book.set(key, b);
  }
  const lines = [...out.values()].map((r) => ({ ...r, held: (book.get(r.key)?.qty ?? 0) > 1e-4 })).sort((a, b) => b.lastSale.localeCompare(a.lastSale));
  return { lines, total: lines.reduce((s, r) => s + r.gain, 0) };
}
