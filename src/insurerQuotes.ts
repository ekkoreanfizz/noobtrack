import type { AppState, Holding } from '@/types';

/**
 * 1.6.3: in an assurance vie / PER read from the insurer's statements, the supports that are ETF with an
 * ISIN get their stock-exchange price (and the day's change) like the other lines; the statement's unit
 * value stays in `manualPrice` as the reference. Funds that are not listed (Eurazeo…) keep the statement's price.
 */
export const ISIN_SHAPE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

export function isAutoQuoted(state: Pick<AppState, 'brokerEnvelopes'>, h: Holding): boolean {
  const env = state.brokerEnvelopes.find((e) => e.id === h.envelopeId);
  return !!env?.statements?.length && h.type === 'ETF' && ISIN_SHAPE.test(h.isin ?? h.ticker);
}

/** Price kept by hand or by the statement, not looked up on the stock exchange. */
export const isManual = (state: Pick<AppState, 'brokerEnvelopes'>, h: Holding) => !!h.manualPrice && !isAutoQuoted(state, h);

/**
 * A stock-exchange price far from the insurer's unit value (another share class, a dollar listing…) is not
 * taken: the line keeps the statement's price. 25 % leaves room for the months since the statement.
 */
export const plausible = (h: Holding, price: number) => !h.manualPrice || Math.abs(price / h.manualPrice - 1) <= 0.25;
