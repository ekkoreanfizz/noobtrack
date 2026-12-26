import { gainThisMonth, investGain, settled, trackingStart } from '@/netWorthPeriod';
import { dayMs, msDay, openPeriod, opensOn, timeAxis } from '@/chartDates';
import { believableDay, isManual, plausible } from '@/insurerQuotes';
import { fetchDaily } from '@/recap';
import { refreshAllPrices } from '@/quotes';
import { handleStockQuotes } from '../../server/stockQuotes';
import type { AppState, Holding } from '@/types';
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
const fell = [['2026-12-10', 10000, 10000], ['2026-12-11', 8500, 10000], ['2026-12-12', 8600, 10000]].map(([date, value, cost]) => ({ date: String(date), value: Number(value), cost: Number(cost), total: Number(value) }));
eq('départ : −15 % des marchés le premier mois n’est pas une saisie', [trackingStart(fell, fell), trackingStart(fell)], ['2026-12-10', '2026-12-11']);
eq('départ : vide', trackingStart([]), '');
eq('départ : un gros versement après un mois reste dans la courbe', trackingStart([...nw, { date: '2027-03-01', total: 60000 }]), '2026-12-05');

// Bien saisi, corrigé ou effacé le premier mois : compté depuis le début, la courbe d'avant reste.
const days = (list: [string, number, number][]) => list.map(([d, savings, realEstate]) => ({ date: `2026-12-${d}`, total: savings + realEstate, savings, investments: 0, employeeSavings: 0, realEstate }));
const read = (list: [string, number, number][]) => { const r = settled(days(list)); return [r.days.map((s) => s.total), r.days[0]?.date.slice(8), r.carried.slice(8)]; };
eq('bien ajouté : courbe gardée, saisie des comptes toujours écartée', read([['09', 1000, 0], ['14', 30000, 0], ['20', 30200, 0], ['25', 30100, 200000], ['26', 30100, 200000]]), [[230000, 230200, 230100, 230100], '14', '20']);
eq('bien d’essai ajouté puis effacé : courbe comme sans lui', read([['14', 30000, 0], ['25', 30100, 200000], ['26', 30200, 0]]), [[30000, 30100, 30200], '14', '25']);
eq('bien ajouté le jour où un compte l’est aussi : départ ce jour-là', read([['14', 30000, 0], ['25', 60000, 200000], ['26', 60100, 200000]]), [[260000, 260100], '25', '']);
eq('historique sans saut : inchangé', read([['14', 30000, 0], ['15', 30100, 0]]), [[30000, 30100], '14', '']);
eq('historique vide', read([]), [[], undefined, '']);

// Lignes saisies le 2 avec 2 000 € de plus-value déjà acquise, puis +50 € de marché.
const pf = [{ date: '2026-12-01', value: 500, cost: 500 }, { date: '2026-12-02', value: 12000, cost: 10000 }, { date: '2026-12-03', value: 12050, cost: 10000 }];
eq('gain : plus-value d’avant la saisie pas comptée', investGain(none, pf, '2026-12-01', '2026-12-03'), 50);
eq('gain : versement pas compté, marché du jour gardé', investGain(none, [pf[1], { date: '2026-12-03', value: 13030, cost: 11000 }], '2026-12-02', '2026-12-03'), 30);
eq('gain : vraie baisse de 6 % gardée', investGain(none, [pf[1], { date: '2026-12-03', value: 11280, cost: 10000 }], '2026-12-02', '2026-12-03'), -720);
// Forte baisse ou forte hausse : c'est le marché tant que rien n'a été saisi.
const day = (value: number, cost: number, date = '2026-12-03') => ({ date, value, cost });
const cashOrder = (ticker: string, amount: number, name = 'Apport') => ({ id: ticker, date: '2026-12-03', side: 'buy', qty: 1, price: amount, ticker, name, envelopeId: 'e', fees: 0, ttf: 0 }) as BrokerOrder;
const over = (n: { date: string; value: number; cost: number }, brokerOrders: BrokerOrder[] = []) => investGain({ brokerOrders, dividends: [] }, [pf[1], n], '2026-12-02', '2026-12-03');
eq('gain : −12 % et −40 % en un jour gardés', [over(day(10560, 10000)), over(day(7200, 10000))], [-1440, -4800]);
eq('gain : +15 % en un jour gardé', over(day(13800, 10000)), 1800);
eq('gain : −10 % le jour d’un versement programmé', over(day(11300, 10500), [cashOrder('DCA', 500)]), -1200);
eq('gain : −10 % le jour d’un retrait', over(day(10300, 9500), [cashOrder('DEPOT', 500, 'Retrait')]), -1200);
eq('gain : −10 % le jour où 500 € sont tapés à la main', over(day(11300, 10500)), -1200);
eq('gain : ligne saisie avec sa plus-value, toujours écartée', over(day(17000, 13000)), 0);
eq('gain : ligne saisie avec sa moins-value, toujours écartée', over(day(13500, 13000)), 0);
eq('gain : ligne gagnante effacée, pas une perte', over(day(8000, 8000)), 0);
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

eq('durée : 1 semaine s’ouvre 7 jours après', [opensOn('1w', '2026-12-28'), openPeriod('1w', '2026-12-14', '2026-12-24')], ['2027-01-04', '1w']);
const short = timeAxis('2026-12-14', '2026-12-24');
eq('axe : dates à égale distance, dernier jour compris', short.ticks.map(msDay), ['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-20', '2026-12-22', '2026-12-24']);
eq('axe : borné à la courbe', short.domain, [dayMs('2026-12-14'), dayMs('2026-12-24')]);
eq('axe : au-delà de 3 mois, le 1er du mois', timeAxis('2026-01-10', '2026-06-05').ticks.map(msDay), ['2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01']);

// ETF d'un PER dont la ligne a été modifiée à la main (plus de manualPrice) : le relevé sert encore de repère.
const ETF_ISIN = 'IE00BFNM3G45';
const etf = { id: 'h1', name: 'ETF EXEMPLE', ticker: ETF_ISIN, type: 'ETF', envelopeId: 'per', qty: 100, pru: 10, price: 12, manualPrice: null } as unknown as Holding;
const fund = { ...etf, id: 'h2', name: 'FONDS EXEMPLE', ticker: 'UC-FONDS-EXEMPLE', type: 'Fonds' } as Holding;
const per = {
  brokerEnvelopes: [{ id: 'per', name: 'PER', kind: 'PER', cash: 0, statements: [{ date: '2026-12-01', paidIn: 1000, value: 2200, lines: [{ name: 'ETF EXEMPLE', isin: ETF_ISIN, units: 100, value: 1200 }, { name: 'FONDS EXEMPLE', units: 10, value: 1000 }], payments: [], balanced: true, sumLines: 2200 }] }],
  holdings: [etf], brokerOrders: [{ id: 'o', envelopeId: 'per', ticker: ETF_ISIN, name: 'ETF EXEMPLE', side: 'buy', qty: 100, price: 10, fees: 0, ttf: 0, date: '2026-12-01', initial: true }],
} as unknown as AppState;
eq('cours : loin du relevé refusé, même ligne modifiée', [plausible(per, etf, 7.4), plausible(per, etf, 12.3)], [false, true]);
eq('cours : fonds du relevé jamais cherché en Bourse', isManual(per, fund), true);
eq('jour : +66 % sur un ETF refusé, sur une action gardé', [believableDay(etf, 66), believableDay({ ...etf, type: 'Action' } as Holding, 66), believableDay(etf, -6)], [false, true, true]);

async function badQuote() {
  const real = globalThis.fetch, log = console.log; console.log = () => {};
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
  const reply = (price: number, pct: number) => { globalThis.fetch = (async () => new Response(JSON.stringify({ quotes: [{ ticker: 'X.DE', isin: ETF_ISIN, price, currency: 'EUR', changePercent: pct }] }))) as typeof fetch; };
  let s = per; const set = (fn: (p: AppState) => AppState) => { s = fn(s); };
  reply(7.4, 0); const r = await refreshAllPrices(per, set); const kept = s.holdings[0].price;
  reply(12.3, 66); const day = await fetchDaily(per); await refreshAllPrices(per, set); const good = s.holdings[0].price;
  // Yahoo ne connaît que la cotation figée de Londres : aucun cours plutôt qu'un faux.
  globalThis.fetch = (async (u: unknown) => (String(u).includes('/search') ? new Response(JSON.stringify({ quotes: [{ symbol: '0XXX.IL', quoteType: 'ETF' }] })) : String(u).includes('justetf') ? new Response('', { status: 404 }) : new Response(JSON.stringify({ chart: { result: [{ meta: { symbol: '0XXX.IL', currency: 'EUR', regularMarketPrice: 7.4 }, timestamp: [], indicators: { quote: [{}] } }] } })))) as typeof fetch;
  const server = await handleStockQuotes({ isins: [ETF_ISIN], isinTickers: [ETF_ISIN] });
  globalThis.fetch = real; console.log = log;
  eq('actualiser : faux cours ignoré, ancien gardé, ligne signalée', [kept, r.fail], [12, 1]);
  eq('actualiser : bon cours pris, fausse hausse du jour écartée', [good, day.size], [12.3, 0]);
  eq('serveur : cotation figée de Londres refusée', (server.json as { quotes: { price: number | null }[] }).quotes[0].price, null);
}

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
void (async () => { await isinCheck(); await badQuote(); console.log(`v24 : ${ok} OK, ${ko} KO`); if (ko) process.exitCode = 1; })();
