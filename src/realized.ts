import type { AppState } from '@/types';
import { chronological } from '@/positions';

/**
 * Gains made when selling (« plus-values réalisées »): each sale, in date order, against the average cost
 * of the line at that moment (fees and TTF of the purchases included, fees of the sale taken off).
 * The latent gain only counts the lines still held: without this, a line sold with a gain vanishes.
 */
export interface RealizedLine { key: string; envelopeId: string; ticker: string; name: string; gain: number; lastSale: string; lastId: string; sold: number; held: boolean;
  /** Days between the purchases and the sales, weighted by the money put in; undefined when a line entered as already held has no purchase date. */
  days?: number }

const dayNo = (iso: string) => Date.parse(iso.slice(0, 10)) / 864e5;
/** Gain per year of a line held a year or more. Shorter, a few weeks would turn into absurd yearly figures. */
export function yearlyRate(l: Pick<RealizedLine, 'gain' | 'sold' | 'days'>): number | null {
  const cost = l.sold - l.gain;
  return l.days !== undefined && l.days >= 365 && cost > 0 && l.sold > 0 ? ((l.sold / cost) ** (365.25 / l.days) - 1) * 100 : null;
}
/** « 14 mois », « 2 ans et 3 mois », « 12 jours ». */
export function heldFor(days: number): string {
  if (days < 31) return days < 1 ? 'moins d’un jour' : `${Math.round(days)} jour${Math.round(days) > 1 ? 's' : ''}`;
  const m = Math.round(days / 30.44), y = Math.floor(m / 12), r = m % 12;
  return m < 24 ? `${m} mois` : `${y} ans${r ? ` et ${r} mois` : ''}`;
}

export function realizedGains(state: Pick<AppState, 'brokerOrders'>, year?: number): { lines: RealizedLine[]; total: number } {
  const book = new Map<string, { qty: number; cost: number; day: number }>();
  const out = new Map<string, RealizedLine & { spent: number; heldDays: number }>();
  const orders = chronological((state.brokerOrders ?? []).filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA'));
  for (const o of orders) {
    const key = `${o.envelopeId}|${o.ticker}`;
    const b = book.get(key) ?? { qty: 0, cost: 0, day: 0 };
    if (o.side === 'buy') {
      // `day`: average purchase day, weighted like the average cost (NaN when unknown).
      const paid = o.qty * o.price + o.fees + (o.ttf || 0), day = o.initial ? NaN : dayNo(o.date);
      b.day = b.cost + paid > 0 ? (b.cost > 0 ? b.day * b.cost + day * paid : day * paid) / (b.cost + paid) : day;
      b.qty += o.qty; b.cost += paid;
    }
    else if (b.qty > 0) {
      const q = Math.min(o.qty, b.qty);
      const avg = b.cost / b.qty;
      const gain = q * o.price - o.fees - q * avg;
      b.qty -= q; b.cost = b.qty > 1e-9 ? avg * b.qty : 0;
      if (year === undefined || o.date.startsWith(String(year))) {
        const r = out.get(key) ?? { key, envelopeId: o.envelopeId, ticker: o.ticker, name: o.name, gain: 0, lastSale: o.date, lastId: o.id, sold: 0, held: false, spent: 0, heldDays: 0 };
        r.gain += gain; r.sold += q * o.price; r.lastSale = o.date; r.lastId = o.id; r.spent += q * avg; r.heldDays += q * avg * (dayNo(o.date) - b.day);
        out.set(key, r);
      }
    }
    book.set(key, b);
  }
  const lines = [...out.values()].map(({ spent, heldDays, ...r }) => ({ ...r, days: spent > 0 && Number.isFinite(heldDays) ? heldDays / spent : undefined, held: (book.get(r.key)?.qty ?? 0) > 1e-4 })).sort((a, b) => b.lastSale.localeCompare(a.lastSale));
  return { lines, total: lines.reduce((s, r) => s + r.gain, 0) };
}
