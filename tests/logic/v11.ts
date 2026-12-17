import { buildWeek } from '@/weekSummary';
import { niceTicks } from '@/format';
import type { ComputedPosition } from '@/positions';
import type { Candle } from '@/priceStats';
import type { DayQuote } from '@/recap';

// 1.6.1 : résumé de la semaine, graduations rondes. Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
const days = (closes: [string, number][]): Candle[] => closes.map(([date, close]) => ({ date, close, high: close, low: close, volume: null }));
const pos = (ticker: string, value: number): ComputedPosition => ({ ticker, name: ticker, envelopeId: 'e', qty: 1, avgCost: value, price: value, value, cost: value, pnl: 0, pnlPct: 0, weight: 0 } as ComputedPosition);
const week = days([['2026-12-04', 100], ['2026-12-07', 101], ['2026-12-10', 103], ['2026-12-11', 102]]);
const daily = new Map<string, DayQuote>([['e|A', { pct: 0, time: null, symbol: 'A.PA' }], ['e|B', { pct: 0, time: null, symbol: 'B.PA' }]]);
const candles = { '^FCHI': week, 'A.PA': days([['2026-12-04', 50], ['2026-12-11', 55]]), 'B.PA': days([['2026-12-04', 20], ['2026-12-11', 19]]) };
const st = { brokerOrders: [], dividends: [] };

// Sans jour noté il y a une semaine : estimation sur les lignes.
const w = buildWeek(st, [pos('A', 1100), pos('B', 950)], daily, candles, [], new Date(2026, 11, 12));
eq('semaine : CAC du 4 au 11 déc.', [w.indices[0]?.label, w.from, w.to], ['CAC 40', '2026-12-04', '2026-12-11']);
eq('semaine : CAC +2 %', w.indices[0]?.pct, 2);
eq('semaine : meilleure ligne A +10 %', [w.lines[0].key, Math.round(w.lines[0].pct * 100) / 100], ['e|A', 10]);
eq('semaine : A a gagné 100 €', w.lines[0].eur, 100);
eq('semaine : B a perdu 50 €', w.lines[1].eur, -50);
eq('semaine : pas de jour noté → estimation +50 €', [w.gain, Math.round(w.estimate!.eur)], [null, 50]);
eq('semaine : estimation en % (50 / 2000)', w.estimate?.pct, 2.5);

// Avec des jours notés : gain hors versements (1 000 € ajoutés ne comptent pas).
const pf = [{ date: '2026-12-04', value: 2000, cost: 2000 }, { date: '2026-12-11', value: 3100, cost: 3000 }];
const w2 = buildWeek(st, [pos('A', 1100)], daily, candles, pf, new Date(2026, 11, 12));
eq('semaine : jours notés → +100 € hors argent ajouté', [w2.gain?.eur, w2.gain?.pct, w2.estimate], [100, 5, null]);
// Jour noté trop récent (3 jours) : pas de gain de « semaine », estimation à la place.
const w3 = buildWeek(st, [pos('A', 1100)], daily, candles, [{ date: '2026-12-08', value: 2000, cost: 2000 }, pf[1]], new Date(2026, 11, 12));
eq('semaine : jour noté trop récent → estimation', [w3.gain, Math.round(w3.estimate!.eur)], [null, 100]);
// Ligne sans cours : ignorée.
eq('semaine : ligne sans cours ignorée', buildWeek(st, [pos('C', 10)], daily, candles, [], new Date(2026, 11, 12)).lines.length, 0);

eq('graduations rondes 0–1234', niceTicks(0, 1234), [0, 500, 1000, 1500]);
console.log(`v11 : ${ok} OK, ${ko} KO`);
if (ko) process.exitCode = 1;
