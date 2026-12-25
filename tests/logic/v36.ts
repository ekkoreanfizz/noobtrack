/** 1.9.31 : une vente, ou un titre acheté et vendu le même jour, ne fausse plus la performance. */
import { dailyPerformance } from '@/dailyPerformance';
import type { BrokerOrder } from '@/types';

let ok = 0, ko = 0;
const eq = (name: string, got: number, want: number) => { if (Math.abs(got - want) < 0.005) ok++; else { ko++; console.log(`KO ${name} : ${got} au lieu de ${want}`); } };
const order = (o: object) => ({ id: Math.random().toString(), envelopeId: 'pea', name: 'X', side: 'buy', fees: 0, ttf: 0, ...o }) as unknown as BrokerOrder;
const closes = (o: Record<string, Record<string, number>>) => new Map(Object.entries(o).map(([t, c]) => [t, new Map(Object.entries(c))]));
const last = (orders: BrokerOrder[], c: Record<string, Record<string, number>>) => (dailyPerformance({ orders, closes: closes(c) }).perf.at(-1)!.index - 1) * 100;

const A = { A: { '2026-12-09': 100, '2026-12-10': 120 } };
const buy = order({ ticker: 'A', date: '2026-12-09', qty: 10, price: 100 });
const sale = (qty: number, price = 120) => order({ ticker: 'A', date: '2026-12-10', side: 'sell', qty, price });
eq('sans vente : +20 %', last([buy], A), 20);
eq('la moitié vendue le jour de la hausse : toujours +20 %', last([buy, sale(5)], A), 20);
eq('tout vendu : toujours +20 %', last([buy, sale(10)], A), 20);
eq('vendu sous le cours du soir : le manque compte', last([buy, sale(5, 110)], A), 15);
// 500 € achetés puis revendus le premier jour avec 3 € de perte, et une petite ligne de 20 € gardée.
const day = [order({ ticker: 'B', date: '2026-12-09', qty: 5, price: 100 }), order({ ticker: 'B', date: '2026-12-09', side: 'sell', qty: 5, price: 99.4 }), order({ ticker: 'C', date: '2026-12-09', qty: 1, price: 20 })];
eq('aller-retour du premier jour : −0,58 %, et non −13 %', last(day, { B: { '2026-12-09': 99 }, C: { '2026-12-09': 20, '2026-12-10': 20 } }), -3 / 520 * 100);
console.log(`1.9.31 performance : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
