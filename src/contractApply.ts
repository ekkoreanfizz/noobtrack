import type { AppState, BrokerOrder, Holding } from '@/types';
import type { ContractStatement } from '@/contractStatement';
import { feesOf } from '@/contracts';
import { uid } from '@/format';

const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
/** Ticker of a support: its ISIN, else a name-based code. */
export const supportTicker = (l: { isin?: string; name: string }) => l.isin ?? `UC-${slug(l.name)}`;

/** Accounts whose lines come from the insurer's statements (not from orders typed in). */
export const fromStatements = (state: Pick<AppState, 'brokerEnvelopes'>, envelopeId: string) =>
  !!state.brokerEnvelopes.find((e) => e.id === envelopeId)?.statements?.length;

/**
 * Applies a statement to an assurance vie / PER account. The statement is kept in the account's
 * history. If it is the latest one, the account's lines become exactly the statement's: lines sold
 * or switched (arbitrages) disappear, new ones appear. The amount paid in is spread over the
 * lines in proportion to their value, so the account's gain is value − total paid in.
 */
export function applyContractStatement(p: AppState, envelopeId: string, st: ContractStatement): AppState {
  const env = p.brokerEnvelopes.find((e) => e.id === envelopeId);
  if (!env) return p;
  const history = [...(env.statements ?? []).filter((x) => x.date !== st.date), st].sort((a, b) => a.date.localeCompare(b.date));
  const latest = history[history.length - 1] === st;
  const contract = env.kind === 'PER' && /MATLA/i.test(st.contract ?? '')
    ? { presetId: 'bourso-per-matla', mode: st.profile ?? env.contract?.mode ?? 'equilibre', fees: feesOf('bourso-per-matla', st.profile ?? env.contract?.mode ?? 'equilibre') }
    : env.contract;
  const envelopes = p.brokerEnvelopes.map((e) => (e.id === envelopeId ? { ...e, statements: history, ...(contract ? { contract } : {}), ...(latest ? { cash: 0 } : {}) } : e));
  if (!latest) return { ...p, brokerEnvelopes: envelopes };

  const orders: BrokerOrder[] = st.lines.filter((l) => l.units > 0 && l.value > 0).map((l) => {
    const cost = st.value > 0 ? (st.paidIn * l.value) / st.value : l.value;
    // A PRU typed by the user (from the insurer's app) is kept from one statement to the next.
    const typed = p.holdings.find((h) => h.envelopeId === envelopeId && h.ticker === supportTicker(l))?.pruSaisi;
    return { id: uid(), date: st.date, side: 'buy', ticker: supportTicker(l), name: l.name, isin: l.isin, qty: l.units, price: typed && typed > 0 ? typed : +(cost / l.units).toFixed(6), envelopeId, fees: 0, ttf: 0, initial: true };
  });
  const old = new Map(p.holdings.filter((h) => h.envelopeId === envelopeId).map((h) => [h.ticker, h]));
  const holdings: Holding[] = st.lines.filter((l) => l.units > 0 && l.value > 0).map((l, i) => {
    const t = supportTicker(l);
    const prev = old.get(t);
    return {
      ...(prev ?? { id: uid(), sectors: [], regions: [], dividend: 0, type: /\bETF\b/i.test(l.name) ? 'ETF' as const : 'Fonds' as const }),
      ticker: t, name: l.name, ...(l.isin ? { isin: l.isin } : {}), envelopeId,
      qty: l.units, pru: +((st.paidIn * l.value) / st.value / l.units).toFixed(6), price: +(l.value / l.units).toFixed(6),
      // The insurer's unit value: not replaced by a stock-exchange quote.
      manualPrice: +(l.value / l.units).toFixed(6), sortOrder: i,
    };
  });
  return {
    ...p,
    brokerEnvelopes: envelopes,
    brokerOrders: [...p.brokerOrders.filter((o) => o.envelopeId !== envelopeId), ...orders],
    holdings: [...p.holdings.filter((h) => h.envelopeId !== envelopeId), ...holdings],
  };
}

/**
 * Sets (or clears, with null) the PRU of an insurer's support: the line's initial order then costs PRU × units,
 * so its gain is the real one. Cleared: back to the share of the total paid in (`h.pru`, from the statement).
 */
export function setStatementPru(p: AppState, envelopeId: string, ticker: string, pru: number | null): AppState {
  const h = p.holdings.find((x) => x.envelopeId === envelopeId && x.ticker === ticker);
  if (!h) return p;
  const price = pru && pru > 0 ? pru : h.pru;
  return {
    ...p,
    holdings: p.holdings.map((x) => (x === h ? { ...x, pruSaisi: pru && pru > 0 ? pru : null } : x)),
    brokerOrders: p.brokerOrders.map((o) => (o.envelopeId === envelopeId && o.ticker === ticker && o.initial ? { ...o, price } : o)),
  };
}
