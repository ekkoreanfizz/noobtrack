import { heldFor, realizedGains, yearlyRate } from '../../src/realized';
import type { BrokerOrder } from '../../src/types';

// Sales: how long the line was kept, and its gain per year.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const o = (side: 'buy' | 'sell', qty: number, price: number, date: string, initial?: boolean): BrokerOrder => ({ id: date + side, envelopeId: 'e', ticker: 'A', name: 'A', side, qty, price, fees: 0, ttf: 0, date, initial });
const line = (...orders: BrokerOrder[]) => { const l = realizedGains({ brokerOrders: orders }).lines[0]; return [l.days === undefined ? null : heldFor(l.days), yearlyRate(l)?.toFixed(1) ?? null]; };
eq('gardé 2 ans : +21 % = +10 % par an', line(o('buy', 10, 100, '2024-01-01'), o('sell', 10, 121, '2026-01-01')), ['2 ans', '10.0']);
eq('deux achats : durée moyenne', line(o('buy', 10, 100, '2024-01-01'), o('buy', 10, 100, '2025-01-01'), o('sell', 20, 110, '2026-01-01')), ['18 mois', '6.6']);
eq('moins d’un an : pas de rendement par an', line(o('buy', 10, 100, '2025-12-01'), o('sell', 10, 110, '2025-12-13')), ['12 jours', null]);
eq('ligne déjà détenue : date d’achat inconnue', line(o('buy', 10, 100, '2024-01-01', true), o('sell', 10, 121, '2026-01-01')), [null, null]);
eq('tout vendu puis racheté : la durée repart de zéro', line(o('buy', 10, 100, '2010-01-01'), o('sell', 10, 121, '2011-01-01'), o('buy', 10, 100, '2025-01-01'), o('sell', 10, 121, '2026-01-01')), ['12 mois', '21.0']);
console.log(`v47 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
