import { computePositions } from '@/positions';
import { realizedGains } from '@/realized';
import { sma, rsi, range52, maxDrawdown, riskOf, sentenceOf, versusFund, datedOrders, readingAt, bigMoves, type Candle } from '@/priceStats';
import { lineTwo, indexTwo, versusMarket } from '@/recapText';
import { marketKindOf } from '@/newsKind';
import { investGain, postOf, periodFrom, showPct } from '@/netWorthPeriod';
import { simulate } from '@/components/portfolio/ReinforceSim';
import { bigMovers } from '@/components/MoveAlert';
import { fundCosts } from '@/components/portfolio/FundCosts';
import { isHedged } from '@/portfolioRisk';
import { overlapOf } from '@/components/portfolio/FundOverlap';
import { parseTer } from '../../server/justetf';
import { parseCandles } from '../../server/priceHistory';
import type { AppState, BrokerOrder, Holding } from '@/types';
import type { RecapLine } from '@/recap';

// Version 1.4.0 : cours et risque, plus-values réalisées, récap en 2 lignes, patrimoine, renfort, frais des ETF.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
const order = (id: string, date: string, side: 'buy' | 'sell', qty: number, price: number, fees = 0): BrokerOrder => ({ id, date, side, ticker: 'X.PA', name: 'X', qty, price, envelopeId: 'e', fees, ttf: 0 });
const hold = (o: Partial<Holding> = {}): Holding => ({ id: 'h', name: 'X', ticker: 'X.PA', sectors: [], type: 'Action', qty: 0, pru: 0, price: 130, dividend: 0, envelopeId: 'e', ...o });

// Ordres stockés du plus récent au plus ancien (comme le panneau d'ordre) : le PRU doit rester juste.
const newestFirst = [order('s', '2026-12-10', 'sell', 5, 120), order('b', '2026-12-01', 'buy', 10, 100)];
const pos = computePositions({ brokerOrders: newestFirst, holdings: [hold()] })[0];
eq('ordres du plus récent au plus ancien : PRU 100', pos.avgCost, 100);
eq('ordres du plus récent au plus ancien : plus-value latente +150', pos.pnl, 150);
const sameDay = computePositions({ brokerOrders: [order('s', '2026-12-01', 'sell', 5, 120), order('b', '2026-12-01', 'buy', 10, 100)], holdings: [hold()] })[0];
eq('même jour : achat avant vente', sameDay.qty, 5);

// Plus-values réalisées
const rg = realizedGains({ brokerOrders: [...newestFirst, order('s2', '2025-06-01', 'sell', 1, 50), order('b0', '2025-01-01', 'buy', 2, 40, 2)] });
eq('réalisé : vente à 120 d’un PRU 100 → +100', realizedGains({ brokerOrders: newestFirst }).total, 100);
eq('réalisé : deux ventes d’une même ligne cumulées (9 + 5 × (120 − 1 041 / 11))', rg.total, 9 + 5 * (120 - 1041 / 11));
eq('réalisé : frais d’achat dans le PRU (2 × 40 + 2 = 41 par part) → +9', realizedGains({ brokerOrders: [order('s2', '2025-06-01', 'sell', 1, 50), order('b0', '2025-01-01', 'buy', 2, 40, 2)] }).total, 9);
eq('réalisé : année 2025 seulement', realizedGains({ brokerOrders: [...newestFirst, order('s2', '2025-06-01', 'sell', 1, 50), order('b0', '2025-01-01', 'buy', 2, 40, 2)] }, 2025).total, 9);
eq('réalisé : frais de vente retirés', realizedGains({ brokerOrders: [order('b', '2026-01-01', 'buy', 10, 100), order('s', '2026-02-01', 'sell', 10, 110, 5)] }).total, 95);

// Cours et risque
const day = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10);
const flat = (n: number, f: (i: number) => number, vol = 1000): Candle[] => Array.from({ length: n }, (_, i) => ({ date: day(i), close: f(i), high: f(i) * 1.01, low: f(i) * 0.99, volume: vol }));
const up = flat(30, (i) => 100 + i);
eq('moyenne 20 jours', sma(up, 20)[29], 119.5);
eq('RSI : que des hausses → 100', rsi(up)[29], 100);
const r52 = range52(flat(300, (i) => (i < 150 ? 100 + i : 250 - (i - 150))))!;
eq('52 semaines : plus haut', r52.high, 250);
eq('52 semaines : sous le plus haut', r52.fromHigh, (101 / 250 - 1) * 100);
eq('pire baisse : de 250 à 101', maxDrawdown(flat(300, (i) => (i < 150 ? 100 + i : 250 - (i - 150)))).pct, (101 / 250 - 1) * 100);
const calm = flat(260, (i) => 100 * (1 + 0.002 * Math.sin(i)));
eq('risque : calme', riskOf(calm)?.label, 'Calme');
const wild = flat(260, (i) => 100 * (1 + (i % 2 ? 0.04 : -0.04)));
eq('risque : très agitée', riskOf(wild)?.label, 'Très agitée');
const drop = [...flat(80, () => 100), { date: day(80), close: 90, high: 100, low: 89, volume: 3000 }];
eq('gros mouvement repéré', bigMoves(drop).map((m) => m.index), [80]);
const rd = readingAt(drop, 80);
eq('lecture : plus bas de 20 séances cassé', rd.broke, 'plus bas');
eq('lecture : volume × 3', rd.volumeRatio, 3);
eq('lecture : phrase', rd.sentence.startsWith('Cassure du plus bas de 20 séances avec un volume élevé'), true);
eq('phrase : toujours « à confirmer »', sentenceOf({ pct: 5, sma20: 'au-dessus', sma50: 'au-dessus', broke: null, rsi: 75, volumeRatio: null }).endsWith('À confirmer à la clôture des prochains jours.'), true);
// Même argent dans un ETF Monde : achat 1 000 € quand l'ETF vaut 10, il vaut 12 → +20 %
eq('achat au cours du jour', datedOrders([{ date: '2026-12-10', px: 36 }], [{ date: '2026-12-10', close: 36.22 }]), true);
eq('PRU repris plus tard', datedOrders([{ date: '2026-12-10', px: 30 }], [{ date: '2026-12-10', close: 36.22 }]), false);
const vs = versusFund([{ date: '2026-01-05', side: 'buy', amount: 1000, qty: 10 }], 900, [{ date: '2026-01-05', close: 10 }, { date: '2026-12-15', close: 12 }])!;
eq('ETF Monde : +20 %', vs.fund, 20);
eq('ta ligne : −10 %', vs.line, -10);
eq('écart en euros', vs.diff, 300);

// Serveur : bougies et frais
const cand = parseCandles({ chart: { result: [{ meta: { gmtoffset: 3600, currency: 'EUR' }, timestamp: [1765800000, 1765886400], indicators: { quote: [{ close: [10, null], high: [11, 12], low: [9, 8], volume: [500, 600] }] } }] } });
eq('bougies : jour sans clôture écarté', cand.points.length, 1);
eq('bougies : volume', cand.points[0].volume, 500);
eq('justETF : frais 0,20 %', parseTer('<span data-testid="etf-profile-header_ter-value">0,20% p.a.</span>'), 0.2);
eq('justETF : pas de frais', parseTer('<html></html>'), null);

// Récap en 2 lignes
const line = (o: Partial<RecapLine>): RecapLine => ({ key: 'k', name: 'Saint-Gobain', value: 1000, pct: -3.1, dayEur: -32, symbol: 'SGO.PA', bench: { id: 'cac', label: 'CAC 40', pct: -0.4 }, tag: 'moins', why: '', fund: false, weight: '', ...o });
const news = [{ title: 'Saint-Gobain va racheter un concurrent', publisher: 'Zonebourse', link: 'https://x', time: '2026-12-15T16:00:00Z' }];
const t1 = lineTwo(line({}), news, '2026-12-15T00:00:00Z');
eq('récap : raison en 1re ligne', t1.headline, 'Saint-Gobain : la presse parle d’un rachat ou d’une cession.');
eq('récap : société ou marché en 2e ligne', t1.detail, 'Baisse bien plus forte que le CAC 40 (−0,4\u00a0%).');
eq('récap : pas d’article', lineTwo(line({}), [], '2026-12-15T00:00:00Z').headline, 'Saint-Gobain : aucun article trouvé, la cause n’est pas connue.');
eq('récap : suit le marché', versusMarket({ pct: -0.5, bench: { id: 'sp', label: 'S&P 500', pct: -0.6 }, tag: 'suit', fund: true }), 'Baisse comme le S&P 500 (−0,6\u00a0%).');
const fund = (pct: number, bench: number, id = 'cac') => versusMarket({ pct, bench: { id, label: 'CAC 40', pct: bench }, tag: 'suit', fund: true });
eq('récap : proche du marché mais dans l’autre sens', fund(-0.2, 0.1), 'Baisse alors que le CAC 40 (+0,1\u00a0%) monte.');
eq('récap : marché stable', fund(-0.2, 0.02), 'Baisse alors que le CAC 40 (+0,0\u00a0%) est stable.');
eq('récap : bourses mondiales au pluriel', fund(-0.2, 0.1, 'world'), 'Baisse alors que les bourses mondiales (+0,1\u00a0%) montent.');
eq('récap : fonds dans l’autre sens', lineTwo(line({ pct: -0.2, fund: true, tag: 'suit', bench: { id: 'cac', label: 'CAC 40', pct: 0.1 } }), [], '').headline, 'Saint-Gobain : reste proche de son marché.');
eq('thème marché : taux', marketKindOf('La BCE maintient ses taux, le CAC 40 recule'), 'les taux d’intérêt et les banques centrales');
eq('thème marché : douane', marketKindOf('Wall Street chute sur les droits de douane'), 'les droits de douane');
const idx = (id: string, label: string, p: number) => ({ id, label, changePercent: p, price: 1, marketTime: null });
const all = [idx('cac', 'CAC 40', -0.4), idx('stoxx', 'Stoxx 600', -0.3), idx('sp', 'S&P 500', -0.9), idx('nasdaq', 'Nasdaq', -1.4)];
const it = indexTwo(all[0], all, [{ title: 'Le CAC 40 recule, la Fed inquiète', publisher: 'BFM', link: 'https://y', time: '2026-12-15T16:00:00Z' }], '2026-12-15T00:00:00Z');
eq('indice : thème du jour', it.headline, 'CAC 40 −0,4\u00a0% : la presse parle surtout des taux d’intérêt et les banques centrales.');
eq('indice : mouvement mondial', it.detail.startsWith('Toutes les grandes bourses baissent'), true);

// Patrimoine : objets de valeur, périodes, gain réel
const snapOld = { date: '2026-12-09', total: 1259, savings: 201, investments: 1058, employeeSavings: 0, realEstate: 0 };
const snapNew = { date: '2026-12-16', total: 51651, savings: 25523, investments: 17131, employeeSavings: 0, realEstate: 0 };
eq('objets de valeur retrouvés (total − postes)', postOf(snapNew, 'valuables'), 8997);
eq('objets de valeur : 0 avant', postOf(snapOld, 'valuables'), 0);
eq('période 1 mois bornée au 1er jour', periodFrom('1m', '2026-12-16', '2026-12-09'), '2026-12-09');
eq('pas de % le premier mois', showPct('2026-12-09', '2026-12-09'), false);
const pf = [{ date: '2026-12-09', value: 1058, cost: 1000 }, { date: '2026-12-16', value: 17131, cost: 17000 }];
eq('gain réel : saisie de lignes non comptée', investGain({ brokerOrders: [], dividends: [] }, pf, '2026-12-09', '2026-12-16'), 73);

// Renfort, alerte, frais, recoupement
const st = { brokerFeeProfiles: { b: { id: 'b', name: 'B', tiers: [{ upTo: 500, fixedFee: 1.99, pctAfter: 0.6 }] } } } as unknown as AppState;
const p = { ticker: 'SGO.PA', name: 'Saint-Gobain', envelopeId: 'e', qty: 16, avgCost: 77.46, price: 75.08, value: 1201.28, cost: 1239.36, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null };
const sim = simulate(p, { id: 'e', name: 'PEA', kind: 'PEA', cash: 820, brokerId: 'b' }, hold({ isin: 'FR0000125007' }), st, 500, 5000);
eq('renfort : 6 parts pour 500 €', sim && 'pru' in sim ? sim.shares : null, 6);
eq('renfort : frais plafonnés PEA (0,5 % de 450,48 €)', sim && 'pru' in sim ? sim.fee : null, 1.99, 0.01);
eq('alerte : seuil 5 %', bigMovers({ brokerOrders: [order('b', '2026-12-01', 'buy', 10, 100)], holdings: [hold()] } as unknown as AppState, new Map([['e|X.PA', { pct: -8.2 }]]), 5).length, 1);
eq('alerte : sous le seuil', bigMovers({ brokerOrders: [order('b', '2026-12-01', 'buy', 10, 100)], holdings: [hold()] } as unknown as AppState, new Map([['e|X.PA', { pct: -3 }]]), 5).length, 0);
const etf = (t: string, ter: number | null, us: number): Holding => hold({ ticker: t, name: t, type: 'ETF', isin: `IE00000000${t.length}`, terInfo: { pct: ter, fetchedAt: '2026-12-16' }, exposure: { sectors: { Technologie: 100 }, countries: { 'États-Unis': us, Japon: 100 - us } } });
const pp = (t: string, v: number) => ({ ...p, ticker: t, name: t, value: v });
const fc = fundCosts([pp('W', 6000), pp('S', 4000)], [{ ...etf('W', 0.38, 70), isin: 'IE1' }, { ...etf('S', 0.15, 100), isin: 'IE2' }]);
eq('frais : 6 000 × 0,38 % + 4 000 × 0,15 %', fc.yearly, 28.8);
const ov = overlapOf([pp('W', 6000), pp('S', 4000)], [{ ...etf('W', 0.38, 70), isin: 'IE1' }, { ...etf('S', 0.15, 100), isin: 'IE2' }]);
eq('recoupement : 2 fonds surtout aux États-Unis', ov.same.length, 2);
eq('recoupement : pays principal', ov.main, 'États-Unis');
const bond = { ...etf('B', 0.15, 84), name: 'USD Corp Bond', isin: 'IE3' };
eq('recoupement : un fonds d’obligations ne compte pas', overlapOf([pp('W', 6000), { ...pp('B', 4000), name: bond.name }], [{ ...etf('W', 0.38, 70), isin: 'IE1' }, bond]).same.length, 1);
eq('dollar : un fonds « Hedged » est protégé', [isHedged('MSCI USA UCITS ETF HEDGED (ACC)'), isHedged('MSCI USA Unhedged'), isHedged('MSCI USA')].join(), 'true,false,false');

console.log(`v7 : ${ok} OK, ${ko} KO`);
export const v7 = { ok, ko };
