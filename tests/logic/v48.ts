import { saleRecap } from '../../src/saleRecap';
import type { AppState, BrokerOrder, DividendPayment } from '../../src/types';

// The recap shown after a sale: gain with dividends, time held, the same money in a fund.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const o = (id: string, side: 'buy' | 'sell', qty: number, price: number, date: string, x: Partial<BrokerOrder> = {}): BrokerOrder => ({ id, envelopeId: 'e', ticker: 'A', name: 'A', side, qty, price, fees: 0, ttf: 0, date, ...x });
const d = (date: string, amount: number): DividendPayment => ({ id: date, envelopeId: 'e', ticker: 'A', name: 'A', date, amount });
const fund = (day: string) => (day < '2025-01-01' ? 100 : day < '2026-01-01' ? 110 : 130);
const run = (brokerOrders: BrokerOrder[], dividends: DividendPayment[] = []) => saleRecap({ brokerOrders, dividends, brokerEnvelopes: [] as AppState['brokerEnvelopes'] }, 's', fund)!;
const all = run([o('b', 'buy', 10, 100, '2024-01-01', { fees: 5 }), o('s', 'sell', 10, 121, '2026-01-01', { fees: 5 })], [d('2025-06-01', 40), d('2023-06-01', 99), d('2026-06-01', 99)]);
eq('gain, dividendes de la période, frais', [all.gain, all.dividends, all.total, all.fees, all.left], [200, 40, 240, 10, 0]);
eq('par an et ETF', [all.yearly?.toFixed(1), all.fundPct?.toFixed(1)], ['11.3', '30.0']);
const part = run([o('b', 'buy', 20, 100, '2024-01-01'), o('s', 'sell', 5, 121, '2026-01-01')], [d('2025-06-01', 40)]);
eq('vente en partie : sa part des dividendes', [part.gain, part.dividends, part.left], [105, 10, 15]);
const held = run([o('b', 'buy', 10, 100, '2024-01-01', { initial: true }), o('s', 'sell', 10, 121, '2026-01-01')]);
eq('ligne déjà détenue : ni durée, ni par an, ni ETF', [held.days ?? null, held.yearly, held.fundPct], [null, null, null]);
const again = run([o('a', 'buy', 10, 50, '2020-01-01'), o('x', 'sell', 10, 60, '2021-01-01'), o('b', 'buy', 10, 100, '2025-01-01'), o('s', 'sell', 10, 90, '2026-01-01')], [d('2020-06-01', 500)]);
eq('racheté après avoir tout vendu : l’ancienne période ne compte pas', [again.total, again.orders.length], [-100, 2]);
console.log(`v48 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
