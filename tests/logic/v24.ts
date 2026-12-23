import { gainThisMonth, investGain, trackingStart } from '@/netWorthPeriod';
import { openPeriod, opensOn } from '@/chartDates';
import { dayGain, noQuoteText, noQuoteToday } from '@/dayGain';
import { fetchPricesBatch } from '@/services/priceService';
import type { BrokerOrder } from '@/types';

// Courbes de l'accueil : jours de saisie, gain des placements, lignes suivies par ISIN. Chiffres inventés.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const none = { brokerOrders: [], dividends: [] };

const nw = [['2026-12-01', 500], ['2026-12-02', 30000], ['2026-12-04', 22000], ['2026-12-05', 29000], ['2026-12-06', 29050], ['2026-12-20', 29100]].map(([date, total]) => ({ date: String(date), total: Number(total) }));
eq('départ : après la dernière grosse saisie', trackingStart(nw), '2026-12-05');
eq('départ : historique régulier → premier jour', trackingStart(nw.slice(3)), '2026-12-05');
eq('départ : vide', trackingStart([]), '');
eq('départ : un gros versement après un mois reste dans la courbe', trackingStart([...nw, { date: '2027-03-01', total: 60000 }]), '2026-12-05');

// Lignes saisies le 2 avec 2 000 € de plus-value déjà acquise, puis +50 € de marché.
const pf = [{ date: '2026-12-01', value: 500, cost: 500 }, { date: '2026-12-02', value: 12000, cost: 10000 }, { date: '2026-12-03', value: 12050, cost: 10000 }];
eq('gain : plus-value d’avant la saisie pas comptée', investGain(none, pf, '2026-12-01', '2026-12-03'), 50);
eq('gain : versement pas compté, marché du jour gardé', investGain(none, [pf[1], { date: '2026-12-03', value: 13030, cost: 11000 }], '2026-12-02', '2026-12-03'), 30);
eq('gain : vraie baisse de 6 % gardée', investGain(none, [pf[1], { date: '2026-12-03', value: 11280, cost: 10000 }], '2026-12-02', '2026-12-03'), -720);
const order = (side: 'buy' | 'sell', date: string, qty: number, price: number) => ({ id: date, date, side, qty, price, ticker: 'X', name: 'X', envelopeId: 'e', fees: 0, ttf: 0 }) as BrokerOrder;
const sold = { brokerOrders: [order('buy', '2025-01-01', 100, 100), order('sell', '2026-12-03', 50, 120)], dividends: [] };
eq('gain : vendre une ligne gagnante ne change rien ce jour-là', investGain(sold, [pf[1], { date: '2026-12-03', value: 12000, cost: 11000 }], '2026-12-02', '2026-12-03'), 0);
eq('gain du mois : part de la fin de la saisie', gainThisMonth(none, pf, new Date(2026, 11, 3), '2026-12-02'), { gain: 50, since: '2026-12-02' });
eq('gain du mois : mois suivant → depuis le 1er', gainThisMonth(none, [...pf, { date: '2027-01-05', value: 12100, cost: 10000 }], new Date(2027, 0, 5), '2026-12-02'), { gain: 50, since: '2027-01-01' });

const pos = [{ ticker: 'A', envelopeId: 'e', value: 101, name: 'Alpha SA' }, { ticker: 'B', envelopeId: 'e', value: 50, name: 'Fonds Beta' }];
const daily = new Map([['e|A', { pct: 1, time: null, symbol: 'A' }]]);
eq('jour : ligne sans cours nommée', noQuoteText(noQuoteToday(pos, daily)), ' 1\u00a0ligne sans cours du jour, pas comptée : Fonds Beta.');
eq('jour : seulement les lignes cotées', dayGain(pos, daily)?.count, 1);

eq('durée : 1 mois s’ouvre un mois après le premier jour', opensOn('1m', '2026-12-09'), '2027-01-09');
eq('durée : fin de mois', opensOn('1m', '2027-01-31'), '2027-02-28');
eq('durée : historique trop court → Tout', openPeriod('1y', '2026-12-09', '2026-12-23'), 'all');
eq('durée : assez long → gardée', openPeriod('1m', '2026-12-09', '2027-01-09'), '1m');

/** The server answers an ISIN with the symbol it found. */
async function isinCheck() {
  const real = globalThis.fetch, log = console.log;
  const quotes = [{ ticker: 'CW8.PA', isin: 'LU1681043599', price: 700, currency: 'EUR', changePercent: 0.7 }, { ticker: 'XX.SW', isin: 'IE00BFNM3G45', price: 10, currency: 'CHF' }, { ticker: 'AI.PA', price: 170, currency: 'EUR' }];
  globalThis.fetch = (async () => new Response(JSON.stringify({ quotes }))) as typeof fetch;
  console.log = () => {};
  const m = await fetchPricesBatch([{ ticker: 'LU1681043599' }, { ticker: 'IE00BFNM3G45' }, { ticker: 'AI.PA' }]);
  globalThis.fetch = real; console.log = log;
  eq('cours : ligne connue par son ISIN retrouvée', m.get('LU1681043599')?.price, 700);
  eq('cours : autre monnaie refusée', m.has('IE00BFNM3G45'), false);
  eq('cours : ligne connue par son symbole', m.get('AI.PA')?.price, 170);
}
void (async () => { await isinCheck(); console.log(`v24 : ${ok} OK, ${ko} KO`); if (ko) process.exitCode = 1; })();
