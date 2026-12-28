import { isOpen } from '@/closeAccount';
import type { AppState, BrokerOrder } from '@/types';
import { isContractKind } from '@/contracts';

export interface FoundDividend {
  key: string; envelopeId: string; ticker: string; name: string;
  exDate: string; perShare: number; qty: number; gross: number;
  /** Listing currency given by Yahoo; null when unknown. */
  currency: string | null;
  /** The account's currency differs (a dollar dividend in a euro account…): the amount must be typed. */
  convert: boolean;
}

/** Days by which an ex-date can move at the source for the same payment. */
const MOVED = 5;
const SKIP = new Set(['DEPOT', 'DCA']);
export const dividendKey = (envelopeId: string, ticker: string, exDate: string) => `${envelopeId}|${ticker}|${exDate}`;

/** Shares held at the opening of a day: orders dated before it (an order the same day is after the cut). */
export function sharesBefore(orders: BrokerOrder[], envelopeId: string, ticker: string, day: string): number {
  let q = 0;
  for (const o of orders) {
    if (o.envelopeId !== envelopeId || o.ticker !== ticker || o.date >= day) continue;
    q += o.side === 'sell' ? -o.qty : o.qty;
  }
  return Math.max(0, +q.toFixed(6));
}

/** Lines of the accounts that can pay a dividend into the account's cash (not AV / PER: reinvested in the contract; not a closed account). */
export function dividendLines(state: AppState): { envelopeId: string; ticker: string; name: string; first: string }[] {
  const out = new Map<string, { envelopeId: string; ticker: string; name: string; first: string }>();
  const contract = new Set(state.brokerEnvelopes.filter((e) => !isOpen(e) || isContractKind(e.kind)).map((e) => e.id));
  for (const o of state.brokerOrders) {
    if (SKIP.has(o.ticker) || contract.has(o.envelopeId) || o.side !== 'buy') continue;
    const k = `${o.envelopeId}|${o.ticker}`;
    const cur = out.get(k);
    if (!cur || o.date < cur.first) out.set(k, { envelopeId: o.envelopeId, ticker: o.ticker, name: o.name, first: o.date });
  }
  return [...out.values()];
}

/**
 * Dividends paid since each purchase and not yet in the app: each payment of the year counts
 * (quarterly, half-yearly, interim and final…), with the shares held the day before its ex-date.
 * Already there: the same ex-date, or a dividend typed by hand for that line in the 75 days after it
 * (the payment comes some days or weeks after the ex-date). One found earlier whose ex-date has since moved
 * by a few days at the source is the same payment too: never proposed twice, nor once set aside.
 */
export function newDividends(state: AppState, results: Record<string, { currency: string | null; dividends: { date: string; amount: number }[] } | { error: string }>, today = new Date()): FoundDividend[] {
  const todayIso = today.toISOString().slice(0, 10);
  const ignored = new Set(state.dividendsIgnored ?? []);
  const known = state.dividends ?? [];
  const out: FoundDividend[] = [];
  for (const line of dividendLines(state)) {
    const r = results[line.ticker];
    if (!r || 'error' in r) continue;
    const env = state.brokerEnvelopes.find((e) => e.id === line.envelopeId);
    const envCcy = env?.currency ?? 'EUR';
    for (const d of r.dividends) {
      if (d.date < line.first || d.date > todayIso) continue;
      const key = dividendKey(line.envelopeId, line.ticker, d.date);
      const days = (iso: string) => new Date(`${iso}T12:00:00`).getTime() / 86400000;
      const same = (ex: string) => ex === d.date || (Math.abs(days(ex) - days(d.date)) <= MOVED && !r.dividends.some((x) => x.date === ex));
      const prefix = dividendKey(line.envelopeId, line.ticker, '');
      if ([...ignored].some((k) => k.startsWith(prefix) && same(k.slice(prefix.length)))) continue;
      const already = known.some((k) => k.envelopeId === line.envelopeId && k.ticker === line.ticker
        && ((k.exDate && same(k.exDate)) || (!k.exDate && days(k.date) - days(d.date) >= -3 && days(k.date) - days(d.date) <= 75)));
      if (already) continue;
      const qty = sharesBefore(state.brokerOrders, line.envelopeId, line.ticker, d.date);
      if (!(qty > 0)) continue;
      out.push({
        key, envelopeId: line.envelopeId, ticker: line.ticker, name: line.name, exDate: d.date, perShare: d.amount, qty,
        gross: +(d.amount * qty).toFixed(2), currency: r.currency, convert: !!r.currency && r.currency !== envCcy,
      });
    }
  }
  return out.sort((a, b) => b.exDate.localeCompare(a.exDate));
}

/** Asks the app's server for the dividends of the lines (Yahoo Finance). */
export async function fetchDividends(state: AppState): Promise<Record<string, { currency: string | null; dividends: { date: string; amount: number }[] } | { error: string }>> {
  const lines = dividendLines(state);
  if (!lines.length) return {};
  const from = lines.reduce((m, l) => (l.first < m ? l.first : m), lines[0].first);
  const resp = await fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: [...new Set(lines.map((l) => l.ticker))], from }) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return (await resp.json()).results ?? {};
}

export interface UpcomingDividend { month: string; /** Estimated day: last year's ex-date, one year later. */ date: string; envelopeId: string; ticker: string; name: string; perShare: number; qty: number; amount: number; currency: string | null }

/**
 * Next 12 months, estimated: each payment of the last 12 months comes back one year later, same
 * amount per share, with the shares held today. Only an estimate: a company can change or skip it.
 */
export function upcomingDividends(state: AppState, results: Record<string, { currency: string | null; dividends: { date: string; amount: number }[] } | { error: string }>, today = new Date()): UpcomingDividend[] {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const yearAgo = new Date(today); yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const out: UpcomingDividend[] = [];
  for (const line of dividendLines(state)) {
    const r = results[line.ticker];
    if (!r || 'error' in r) continue;
    const qty = sharesBefore(state.brokerOrders, line.envelopeId, line.ticker, iso(tomorrow));
    if (!(qty > 0)) continue;
    for (const d of r.dividends) {
      if (d.date <= iso(yearAgo) || d.date > iso(today)) continue;
      const next = `${Number(d.date.slice(0, 4)) + 1}${d.date.slice(4, 7)}`;
      out.push({ month: next, date: `${Number(d.date.slice(0, 4)) + 1}${d.date.slice(4)}`, envelopeId: line.envelopeId, ticker: line.ticker, name: line.name, perShare: d.amount, qty, amount: +(d.amount * qty).toFixed(2), currency: r.currency });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The next payment of a title, estimated: the earliest of the last 12 months, one year later. Null when it paid nothing. */
export function nextDividend(dividends: { date: string; amount: number }[], today: string): { date: string; amount: number } | null {
  const later = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`;
  return dividends.map((d) => ({ date: later(d.date), amount: d.amount })).filter((d) => d.date > today && later(today) >= d.date).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}
