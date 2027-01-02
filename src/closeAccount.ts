import type { AppState, BrokerEnvelope, BrokerOrder, SavingsDeposit } from '@/types';
import { computePositions, orderCashDelta, type ComputedPosition } from '@/positions';
import { realizedGains } from '@/realized';
import { dividendEur } from '@/returnRate';
import { cashEur, envFxRate } from '@/fx';
import { isoLocal, uid } from '@/format';

/**
 * « Fermer ce compte »: every line sold, all the cash taken out, and what was really received paid into the accounts chosen.
 * The account stays in the state, marked `closed`, with its operations: gains and savings of the year stay right.
 */
export const isOpen = (e: BrokerEnvelope) => !e.closed;

export const renameAccount = (s: AppState, id: string, name: string): AppState => ({ ...s, brokerEnvelopes: s.brokerEnvelopes.map((e) => (e.id === id && name.trim() ? { ...e, name: name.trim() } : e)) });

/** The bank account, which the app doesn't follow: money sent there leaves the net worth shown. */
export const CURRENT_ACCOUNT = 'courant';
/** `to`: « savings:id », « broker:id » or CURRENT_ACCOUNT; amounts in euros. */
export interface ClosePart { to: string; amount: number }

const cents = (v: number) => Math.round(v * 100) / 100;
const linesOf = (s: Pick<AppState, 'brokerOrders' | 'holdings'>, id: string) => computePositions(s).filter((p) => p.envelopeId === id);

/** Sale of a whole line at a price in euros, in the account's currency. */
function sale(e: BrokerEnvelope, p: ComputedPosition, price: number, date: string): BrokerOrder {
  const rate = envFxRate(e);
  return {
    id: uid(), date, side: 'sell', ticker: p.ticker, name: p.name, isin: p.isin, qty: p.qty, price, envelopeId: e.id, fees: 0, ttf: 0,
    ...(e.currency === 'USD' ? { currency: 'USD' as const, priceCcy: price * rate, fxRate: rate } : {}),
  };
}

/** Money moved in or out of an account, in euros (kept in dollars for a dollar account). */
function transfer(e: BrokerEnvelope, eurAmount: number, date: string): BrokerOrder {
  const rate = envFxRate(e), v = Math.abs(eurAmount);
  return {
    id: uid(), date, side: eurAmount > 0 ? 'buy' : 'sell', ticker: 'DEPOT', name: eurAmount > 0 ? 'Apport' : 'Retrait', qty: 1, price: v, envelopeId: e.id, fees: 0, ttf: 0,
    ...(e.currency === 'USD' ? { currency: 'USD' as const, priceCcy: v * rate, fxRate: rate } : {}),
  };
}

/** What comes out of the account, in euros: lines at these prices (by ticker, else the latest known) and cash. */
export function closingValue(s: Pick<AppState, 'brokerOrders' | 'holdings'>, e: BrokerEnvelope, prices: Record<string, number> = {}) {
  const lines = linesOf(s, e.id).reduce((sum, p) => sum + p.qty * (prices[p.ticker] ?? p.price), 0), cash = cashEur(e);
  return { lines: cents(lines), cash: cents(cash), total: cents(lines + cash) };
}

export function closeAccount(s: AppState, id: string, { prices = {}, received, parts }: { prices?: Record<string, number>; received: number; parts: ClosePart[] }, date = isoLocal()): AppState {
  const e = s.brokerEnvelopes.find((x) => x.id === id);
  if (!e || e.closed) return s;
  const { total } = closingValue(s, e, prices);
  const orders = linesOf(s, id).map((p) => sale(e, p, prices[p.ticker] ?? p.price, date));
  if (total > 0) orders.push(transfer(e, -total, date));
  const deposits: SavingsDeposit[] = [];
  const cash = new Map<string, number>(), balance = new Map<string, number>();
  for (const { to, amount } of parts) {
    if (!(amount > 0)) continue;
    const livret = s.savingsAccounts.find((a) => `savings:${a.id}` === to), other = s.brokerEnvelopes.find((x) => `broker:${x.id}` === to);
    if (livret) { deposits.push({ id: uid(), date, accountId: livret.id, amount }); balance.set(livret.id, amount); }
    else if (other) { const o = transfer(other, amount, date); orders.push(o); cash.set(other.id, orderCashDelta(o)); }
  }
  const dca = s.dcaSchedules.filter((d) => d.envelopeId === id && d.active).map((d) => d.id);
  const closed = { date, total, received, cash: e.cash, orders: orders.map((o) => o.id), deposits: deposits.map((d) => d.id), dca };
  return {
    ...s,
    brokerEnvelopes: s.brokerEnvelopes.map((x) => (x.id === id ? { ...x, cash: 0, closed } : cash.has(x.id) ? { ...x, cash: cents(x.cash + cash.get(x.id)!) } : x)),
    brokerOrders: [...s.brokerOrders, ...orders].sort((a, b) => b.date.localeCompare(a.date)),
    savingsAccounts: s.savingsAccounts.map((a) => (balance.has(a.id) ? { ...a, balance: cents(a.balance + balance.get(a.id)!) } : a)),
    savingsDeposits: [...(s.savingsDeposits ?? []), ...deposits],
    dcaSchedules: s.dcaSchedules.map((d) => (dca.includes(d.id) ? { ...d, active: false } : d)),
  };
}

/** What the closing put into each account still there, and can no longer be taken back: its name. */
export function reopenShort(s: AppState, id: string): string | null {
  const c = s.brokerEnvelopes.find((x) => x.id === id)?.closed;
  if (!c) return null;
  const livret = s.savingsAccounts.find((a) => (s.savingsDeposits ?? []).filter((d) => d.accountId === a.id && !d.inBalance && c.deposits.includes(d.id)).reduce((t, d) => t + d.amount, 0) > a.balance + 0.005);
  const other = s.brokerEnvelopes.find((e) => e.id !== id && s.brokerOrders.filter((o) => o.envelopeId === e.id && c.orders.includes(o.id)).reduce((t, o) => t + orderCashDelta(o), 0) > e.cash + 0.005);
  return livret?.name ?? other?.name ?? null;
}

/** Undoes the closing: its sales, withdrawal and payments go, the lines and the cash come back. */
export function reopenAccount(s: AppState, id: string): AppState {
  const c = s.brokerEnvelopes.find((x) => x.id === id)?.closed;
  if (!c) return s;
  const undone = s.brokerOrders.filter((o) => c.orders.includes(o.id)), paid = (s.savingsDeposits ?? []).filter((d) => c.deposits.includes(d.id));
  return {
    ...s,
    brokerEnvelopes: s.brokerEnvelopes.map((e) => {
      if (e.id === id) return { ...e, closed: undefined, cash: c.cash };
      const back = undone.filter((o) => o.envelopeId === e.id).reduce((t, o) => t + orderCashDelta(o), 0);
      return back ? { ...e, cash: cents(e.cash - back) } : e;
    }),
    brokerOrders: s.brokerOrders.filter((o) => !c.orders.includes(o.id)),
    savingsAccounts: s.savingsAccounts.map((a) => {
      const back = paid.filter((d) => d.accountId === a.id && !d.inBalance).reduce((t, d) => t + d.amount, 0);
      return back ? { ...a, balance: cents(a.balance - back) } : a;
    }),
    savingsDeposits: (s.savingsDeposits ?? []).filter((d) => !c.deposits.includes(d.id)),
    dcaSchedules: s.dcaSchedules.map((d) => (c.dca.includes(d.id) ? { ...d, active: true } : d)),
  };
}

/** What a closed account brought over its life: sales and dividends, minus the tax and fees taken when closing. */
export function closedGain(s: Pick<AppState, 'brokerOrders' | 'dividends' | 'brokerEnvelopes'>, e: BrokerEnvelope): number {
  const sold = realizedGains(s).lines.filter((l) => l.envelopeId === e.id).reduce((t, l) => t + l.gain, 0);
  const divs = (s.dividends ?? []).filter((d) => d.envelopeId === e.id).reduce((t, d) => t + dividendEur(d, s.brokerEnvelopes), 0);
  return sold + divs - (e.closed ? e.closed.total - e.closed.received : 0);
}
