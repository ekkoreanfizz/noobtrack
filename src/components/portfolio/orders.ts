import type { BrokerOrder } from '@/types';
import { orderCashDelta } from '@/positions';

/** Money taken out of an account (a sale of cash, or a line named "Retrait…"). */
export const isWithdrawal = (o: BrokerOrder) => o.side === 'sell' || /^retrait/i.test(o.name);

/** Kind of an operation as the history shows it. */
export const typeLabel = (o: BrokerOrder) => (o.initial ? 'REPRISE' : o.ticker === 'DEPOT' ? (isWithdrawal(o) ? 'RETRAIT' : 'APPORT') : o.ticker === 'DCA' ? 'VERSEMENT' : o.side === 'buy' ? 'ACHAT' : 'VENTE');

/** What an operation did to the account's cash (a line already held: its cost, shown negative). */
export const orderAmount = (o: BrokerOrder) => (o.initial ? -o.qty * (o.currency === 'USD' && o.priceCcy !== undefined ? o.priceCcy : o.price) : orderCashDelta(o));

/** A percentage typed in a field ("0,5" → 0.5), 0 when empty or invalid. */
export const toPct = (v: string) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };
