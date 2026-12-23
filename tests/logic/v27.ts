import { defaultYearState } from '@/defaults';
import { embeddedRates } from '@/rates';
import type { AppState, BrokerOrder } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';
import type { Candle } from '@/priceStats';
import { nextYear, storyYear, yearLines, yearStory } from '@/yearStory';

// 1.9.9 : « Mon année ». Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) < 0.05 : JSON.stringify(got) === JSON.stringify(want); if (pass) ok++; else { ko++; console.log('KO', n, '→', got, 'attendu', want); } };
let n = 0;
const order = (ticker: string, side: 'buy' | 'sell', qty: number, price: number, date: string, more: Partial<BrokerOrder> = {}): BrokerOrder => ({ id: `o${n++}`, envelopeId: 'cto', ticker, name: ticker, side, qty, price, fees: 0, ttf: 0, date, ...more });
const pts = (...x: [string, number][]) => x.map(([date, close]) => ({ date, close, high: close, low: close, open: close, volume: 0 }) as unknown as Candle);
const lines = (brokerOrders: BrokerOrder[], c: Record<string, Candle[]>) => yearLines({ brokerOrders }, c, '2026-01-01', '2026-12-31');

const candles = { A: pts(['2025-06-02', 50], ['2025-12-31', 100], ['2026-06-01', 110], ['2026-12-31', 120]) };
eq('tenue toute l’année : cours du 1er janvier', lines([order('A', 'buy', 10, 50, '2025-06-02')], candles)[0].pct, 20);
eq('achetée dans l’année : prix payé, frais compris', lines([order('A', 'buy', 10, 109, '2026-06-01', { fees: 10 })], candles)[0].pct, (1200 / 1100 - 1) * 100);
eq('achetée dans l’année : date', lines([order('A', 'buy', 10, 110, '2026-06-01')], candles)[0].since, '2026-06-01');
eq('déjà détenue, ajoutée en juin : cours de juin, pas le PRU', lines([order('A', 'buy', 10, 20, '2026-06-01', { initial: true })], candles)[0].pct, (120 / 110 - 1) * 100);
eq('renforcée', lines([order('A', 'buy', 10, 50, '2025-06-02'), order('A', 'buy', 10, 110, '2026-06-01')], candles)[0].pct, (2400 / 2100 - 1) * 100);
eq('vendue en partie', lines([order('A', 'buy', 10, 50, '2025-06-02'), order('A', 'sell', 5, 110, '2026-06-01')], candles)[0].pct, ((600 + 550) / 1000 - 1) * 100);
eq('achetée et vendue sans cours', lines([order('Z', 'buy', 10, 10, '2026-02-01'), order('Z', 'sell', 10, 15, '2026-03-01')], {})[0].pct, 50);
eq('vendue avant l’année : absente', lines([order('A', 'buy', 10, 50, '2025-06-02'), order('A', 'sell', 10, 60, '2025-08-02')], candles).length, 0);
eq('sans cours : absente', lines([order('B', 'buy', 1, 10, '2026-02-01')], candles).length, 0);
eq('cours sans rapport avec le prix payé (division du titre) : absente', lines([order('A', 'buy', 1, 500, '2025-06-02')], candles).length, 0);
eq('en dollars : prix en dollars', lines([order('A', 'buy', 10, 95, '2026-06-01', { currency: 'USD', priceCcy: 110, fxRate: 1.16 })], candles)[0].pct, (120 / 110 - 1) * 100);
eq('achat après l’année : ignoré', yearLines({ brokerOrders: [order('A', 'buy', 1, 100, '2026-02-01')] }, candles, '2025-01-01', '2025-12-31').length, 0);

const snap = (date: string, total: number): NetWorthSnapshot => ({ date, total, savings: total, investments: 0, employeeSavings: 0, realEstate: 0 });
const base: AppState = { ...defaultYearState(2026), realEstateAssets: [], brokerOrders: [], dividends: [], holdings: [], brokerEnvelopes: [], savingsDeposits: [] };
const full = yearStory(base, [snap('2025-12-31', 1000), snap('2026-01-31', 1100), snap('2026-02-28', 1400), snap('2026-03-31', 1500), snap('2026-12-31', 2000)], [], 2026, new Date(2026, 11, 31, 12));
eq('année complète : écart', full.bilan.change, 1000);
eq('courbe depuis le 31 décembre d’avant', full.curve[0].date, '2025-12-31');
const best = yearStory(base, [snap('2025-12-31', 1000), snap('2026-01-31', 1040), snap('2026-02-28', 1300), snap('2026-03-31', 1310)], [], 2026, new Date(2026, 2, 31, 12));
eq('plus gros mois', best.bestMonth?.month, 1);
const late = yearStory(base, [snap('2026-12-09', 300), snap('2026-12-10', 9000), snap('2026-12-11', 9010), snap('2026-12-24', 9100)], [], 2026, new Date(2026, 11, 24, 12));
eq('jours de saisie non comptés', [late.bilan.partialFrom, late.bilan.change], ['2026-12-10', 100]);
eq('deux semaines : ni plus gros mois ni rythme', [late.bestMonth, late.pace], [null, null]);
const saver = { ...base, savingsDeposits: [1, 2, 3, 4].map((m) => ({ id: `d${m}`, accountId: 'x', amount: 250, date: `2026-0${m}-10` })) } as AppState;
eq('rythme : 1 000 € en 4 mois → 3 000 € par an', yearStory(saver, [snap('2025-12-31', 1000), snap('2026-04-30', 2000)], [], 2026, new Date(2026, 3, 30, 12)).pace, 3000);

const pea = { ...base, brokerEnvelopes: [{ id: 'cto', name: 'PEA', kind: 'PEA' as const, cash: 0, openedOn: '2023-04-12' }], brokerOrders: [order('A', 'buy', 1, 100, '2026-06-01')], holdings: [{ id: 'h', name: 'A', ticker: 'A', type: 'Action', sectors: [], regions: [], qty: 1, pru: 100, price: 120, dividend: 0, envelopeId: 'cto' }] } as unknown as AppState;
eq('PEA : ses 5 ans', nextYear(pea, full, embeddedRates, false, 2026, new Date(2026, 11, 24)), [{ label: 'Ton PEA aura 5 ans le 12 avril 2028', value: '18,6\u00a0% sur les gains au lieu de 31,4\u00a0%' }]);
eq('janvier : année passée', storyYear([2026, 2027], new Date(2027, 0, 5)), 2026);
eq('avril : année en cours', storyYear([2026, 2027], new Date(2027, 3, 5)), 2027);
console.log(`1.9.9 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
