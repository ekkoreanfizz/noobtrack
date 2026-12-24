import type { AppState, BrokerOrder } from '@/types';
import type { DailyCloses } from '@/dailyPerformance';
import type { DivResults } from '@/dividendStats';

/**
 * Share splits (NVIDIA, 10 for 1, June 2024) and free shares (Air Liquide, 11 for 10): Yahoo rewrites its past
 * prices, but an order typed before keeps its old quantity and price, and the line shows a loss that is not one.
 * The app finds them and offers to correct the old orders; nothing changes without a click.
 */
export interface SplitEvent { date: string; from: number; to: number }
export interface SplitFix { key: string; envelopeId: string; ticker: string; name: string; split: SplitEvent; orderIds: string[]; qtyBefore: number; qtyAfter: number; pruBefore: number; pruAfter: number }

const ratioOf = (s: SplitEvent) => s.to / s.from;
/** A spin-off is sometimes given as an odd split (1281 for 1000): the number of shares does not change, so it is left out. */
const plain = (s: SplitEvent) => s.to !== s.from && Number.isInteger(s.from) && Number.isInteger(s.to) && s.from <= 100 && s.to <= 100;

/** Was this order typed before the split was counted? Its price against the (rewritten) close of its day tells; without a close, yes. */
function untouched(o: BrokerOrder, ratio: number, close: number | undefined): boolean {
  if (o.initial || !close || !(o.price > 0)) return true;
  const gap = Math.log(o.price / close);
  return Math.abs(gap - Math.log(ratio)) < Math.abs(gap);
}

/** Close of the day of the order, or the last one in the week before it. */
function closeOn(c: DailyCloses | undefined, day: string): number | undefined {
  if (!c) return undefined;
  const d = new Date(`${day}T12:00:00Z`);
  for (let i = 0; i < 8; i++, d.setUTCDate(d.getUTCDate() - 1)) { const v = c.get(d.toISOString().slice(0, 10)); if (v) return v; }
  return undefined;
}

/** Lines with a split after one of their orders, not seen yet, and only when shares were held that day. */
export function splitCandidates(state: Pick<AppState, 'brokerOrders'>, results: DivResults, today = new Date()): { envelopeId: string; ticker: string; split: SplitEvent; orders: BrokerOrder[] }[] {
  const iso = today.toISOString().slice(0, 10);
  const lines = new Map<string, BrokerOrder[]>();
  for (const o of state.brokerOrders) {
    if (o.ticker === 'DEPOT' || o.ticker === 'DCA') continue;
    const k = `${o.envelopeId}|${o.ticker}`;
    lines.set(k, [...(lines.get(k) ?? []), o]);
  }
  return [...lines.values()].flatMap((all) => {
    const { ticker, envelopeId } = all[0], r = results[ticker];
    if (!r || 'error' in r) return [];
    return (r.splits ?? []).filter((s) => plain(s) && s.date <= iso).flatMap((split) => {
      const orders = all.filter((o) => o.date < split.date && !o.splitsSeen?.includes(split.date));
      return orders.length ? [{ envelopeId, ticker, split, orders }] : [];
    });
  });
}

/** The corrections to offer, one per split, the oldest first (two splits on a line are answered one after the other). */
export function splitFixes(state: Pick<AppState, 'brokerOrders'>, results: DivResults, closes: Map<string, DailyCloses>, today = new Date()): SplitFix[] {
  const out: SplitFix[] = [], taken = new Set<string>();
  for (const { envelopeId, ticker, split, orders } of splitCandidates(state, results, today)) {
    const line = `${envelopeId}|${ticker}`;
    if (taken.has(line)) continue;
    // A later split not counted yet widens the gap too: the price is compared to all of them together.
    const r = results[ticker], later = 'error' in r ? [] : (r.splits ?? []).filter((s) => plain(s) && s.date >= split.date);
    const old = orders.filter((o) => {
      const left = later.filter((s) => s.date > o.date && !o.splitsSeen?.includes(s.date)).reduce((m, s) => m * ratioOf(s), 1);
      return untouched(o, left, closeOn(closes.get(ticker.toUpperCase()), o.date));
    });
    if (!old.length) continue;
    const held = old.reduce((q, o) => q + (o.side === 'buy' ? 1 : -1) * o.qty, 0);
    if (!(held > 1e-9)) continue;
    const buys = old.filter((o) => o.side === 'buy'), bought = buys.reduce((s, o) => s + o.qty, 0), k = ratioOf(split);
    const pru = bought > 0 ? buys.reduce((s, o) => s + o.qty * o.price, 0) / bought : 0;
    taken.add(line);
    out.push({ key: `${line}|${split.date}`, envelopeId, ticker, name: old[0].name, split, orderIds: old.map((o) => o.id), qtyBefore: held, qtyAfter: +(held * k).toFixed(6), pruBefore: pru, pruAfter: pru / k });
  }
  return out;
}

/** Applies a correction (or only notes the answer « already done »): same money, more shares, a lower price each. */
export function answerSplit(state: AppState, fix: SplitFix, apply: boolean): AppState {
  const k = ratioOf(fix.split), ids = new Set(fix.orderIds);
  return {
    ...state,
    brokerOrders: state.brokerOrders.map((o) => {
      if (!ids.has(o.id)) return o;
      const seen = { ...o, splitsSeen: [...(o.splitsSeen ?? []), fix.split.date] };
      return apply ? { ...seen, qty: +(o.qty * k).toFixed(6), price: o.price / k, ...(o.priceCcy !== undefined ? { priceCcy: o.priceCcy / k } : {}) } : seen;
    }),
  };
}

/** « chaque action est devenue 10 actions », « 1 action gratuite pour 10 ». */
export function splitWords(s: SplitEvent): string {
  if (s.from === 1) return `chaque action est devenue ${s.to} actions`;
  if (s.to === 1) return `${s.from} actions sont devenues 1 action`;
  if (s.to > s.from && s.to - s.from < s.from) return `${s.to - s.from} action${s.to - s.from > 1 ? 's' : ''} gratuite${s.to - s.from > 1 ? 's' : ''} pour ${s.from} détenues`;
  return `${s.from} actions sont devenues ${s.to} actions`;
}
