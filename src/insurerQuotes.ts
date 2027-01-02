import type { AppState, Holding } from '@/types';
import { supportTicker } from '@/contractApply';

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

/** Unit value of the line on the account's latest statement: still known when the line was edited since (which clears `manualPrice`). */
export function statementPrice(state: Pick<AppState, 'brokerEnvelopes'>, h: Holding): number | null {
  const lines = state.brokerEnvelopes.find((e) => e.id === h.envelopeId)?.statements?.at(-1)?.lines ?? [];
  const l = lines.find((x) => supportTicker(x) === h.ticker || (!!h.isin && x.isin === h.isin));
  return l && l.units > 0 && l.value > 0 ? l.value / l.units : null;
}

/** Price kept by hand or by the statement (an SCPI is never quoted), not looked up on the stock exchange. */
export const isManual = (state: Pick<AppState, 'brokerEnvelopes'>, h: Holding) => !isAutoQuoted(state, h) && (h.type === 'SCPI' || !!h.manualPrice || statementPrice(state, h) !== null);

/**
 * A stock-exchange price far from the insurer's unit value (another share class, a dollar listing…) is not
 * taken: the line keeps the statement's price. 25 % leaves room for the months since the statement.
 */
export function plausible(state: Pick<AppState, 'brokerEnvelopes'>, h: Holding, price: number): boolean {
  const ref = h.manualPrice || statementPrice(state, h);
  return !ref || Math.abs(price / ref - 1) <= 0.25;
}

/** A fund does not move by more than 20 % in a session: Yahoo compared the price to one that was wrong the day before. */
export const believableDay = (h: Holding | undefined, pct: number) => h?.type !== 'ETF' || Math.abs(pct) <= 20;
