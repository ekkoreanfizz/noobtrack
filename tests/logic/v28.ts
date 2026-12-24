import { closesInEur, currencyOf } from '../../server/currency';
import { parseDividends } from '../../server/dividends';
import { regularity, specialDividends, tagsFor, yearTotals } from '@/dividendStats';
import { closesRange } from '@/lineCloses';
import { sumOf, whichData } from '@/fileStore';
import { MAIN_STATE_KEY } from '@/backup';
import { answerSplit, splitFixes, splitWords } from '@/splits';
import { todayOf } from '@/today';
import type { Candle } from '@/priceStats';
import type { AppState, BrokerOrder } from '@/types';

// Corrections de l'audit : devises, divisions d'actions, dividendes exceptionnels, signes du jour, données plus récentes ailleurs.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) < 0.005 : JSON.stringify(got) === JSON.stringify(want); if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };

eq('pence : centième de livre', currencyOf('GBp'), { code: 'GBP', per: 100 });
eq('indice sans devise', currencyOf('pts'), null);
eq('cours en euros au taux de chaque jour', closesInEur([{ date: '2026-01-05', close: 120 }, { date: '2026-01-06', close: 120 }, { date: '2026-01-10', close: 100 }], [{ date: '2026-01-06', close: 0.8 }, { date: '2026-01-09', close: 0.5 }], 100), [{ date: '2026-01-06', close: 1.5 }, { date: '2026-01-10', close: 2 }]);

// TotalEnergies : 4 versements par an, plus 1 € le 6 décembre 2022.
const tte = [2021, 2022, 2023, 2024, 2025].flatMap((y, i) => ['01-04', '03-22', '06-21', '09-21'].map((d) => ({ date: `${y}-${d}`, amount: 0.66 + i * 0.03 }))).concat([{ date: '2022-12-06', amount: 1 }]);
const now = new Date('2026-12-24T12:00:00');
eq('exceptionnel repéré', [...specialDividends(tte, now)], ['2022-12-06']);
const y = yearTotals(tte, now).years;
eq('total de l’année gardé', y[1].amount, 3.76);
eq('pas une baisse', regularity(y).cutYear, null);
eq('étiquette', tagsFor({ years: y, noCutYears: 4, cutYear: null, growthPct: 3, yieldPct: 5, payoutRatio: null, price: 50, avgCost: 50 }).some((t) => t.label === 'Dividende exceptionnel en 2022'), true);
eq('passer de 1 à 2 versements n’est pas exceptionnel', specialDividends(['2022-05-10', '2023-05-10', '2023-11-10', '2024-05-10', '2024-11-10'].map((date) => ({ date, amount: 1 })), now).size, 0);
const cut = [{ date: '2019-05-10', amount: 3 }, { date: '2020-05-10', amount: 1 }, { date: '2021-05-10', amount: 1.1 }, { date: '2021-10-10', amount: 1.5 }, { date: '2022-05-10', amount: 3 }];
eq('vraie baisse toujours vue', regularity(yearTotals(cut, new Date('2023-02-01T12:00:00')).years).cutYear, 2020);

const parsed = parseDividends({ chart: { result: [{ meta: { currency: 'USD', gmtoffset: -14400 }, events: { splits: { a: { date: Date.parse('2024-06-10T13:30:00Z') / 1000, numerator: 10, denominator: 1 } } } }] } });
eq('division lue', parsed.splits, [{ date: '2024-06-10', from: 1, to: 10 }]);
const o = (id: string, date: string, qty: number, price: number, more: Partial<BrokerOrder> = {}): BrokerOrder => ({ id, date, side: 'buy', ticker: 'NVDA', name: 'NVIDIA', qty, price, envelopeId: 'c', fees: 1, ttf: 0, ...more });
const st = (brokerOrders: BrokerOrder[]) => ({ brokerOrders }) as AppState;
const res = (...splits: { date: string; from: number; to: number }[]) => ({ NVDA: { currency: 'USD', dividends: [], splits } });
const ten = { date: '2024-06-10', from: 1, to: 10 }, four = { date: '2021-07-20', from: 1, to: 4 };
const closes = new Map([['NVDA', new Map([['2020-03-02', 6], ['2024-01-10', 50], ['2024-07-01', 110]])]]);
const before = st([o('a', '2024-01-10', 5, 500), o('b', '2024-07-01', 2, 111)]);
const [fix] = splitFixes(before, res(ten), closes, now);
eq('division 10 pour 1 : ancien ordre seulement', [fix.orderIds, fix.qtyBefore, fix.qtyAfter, fix.pruAfter], [['a'], 5, 50, 50]);
const after = answerSplit(before, fix, true);
eq('corrigé : même montant', after.brokerOrders[0].qty * after.brokerOrders[0].price, 2500);
eq('corrigé : plus rien à proposer', splitFixes(after, res(ten), closes, now).length, 0);
eq('« déjà bons » : ordres inchangés, plus redemandé', [answerSplit(before, fix, false).brokerOrders[0].qty, splitFixes(answerSplit(before, fix, false), res(ten), closes, now).length], [5, 0]);
eq('ordre déjà au nouveau prix : rien', splitFixes(st([o('a', '2024-01-10', 50, 50)]), res(ten), closes, now).length, 0);
let two = st([o('z', '2020-03-02', 1, 240)]);
for (let i = 0; i < 2; i++) two = answerSplit(two, splitFixes(two, res(four, ten), closes, now)[0], true);
eq('deux divisions l’une après l’autre', [two.brokerOrders[0].qty, two.brokerOrders[0].price, splitFixes(two, res(four, ten), closes, now).length], [40, 6, 0]);
eq('ligne vendue avant : rien', splitFixes(st([o('a', '2024-01-10', 5, 500), o('v', '2024-02-10', 5, 600, { side: 'sell' })]), res(ten), new Map(), now).length, 0);
eq('scission (1281 pour 1000) : laissée de côté', splitFixes(before, res({ date: '2024-06-10', from: 1000, to: 1281 }), closes, now).length, 0);
eq('actions gratuites', splitWords({ date: '', from: 10, to: 11 }), '1 action gratuite pour 10 détenues');

const serie = (n: number, f: (i: number) => number): Candle[] => { const out: Candle[] = []; const d = new Date('2024-01-01T12:00:00Z');
  while (out.length < n) { if (d.getUTCDay() % 6) { const c = f(out.length); out.push({ date: d.toISOString().slice(0, 10), close: c, high: c, low: c, open: c, volume: null } as Candle); } d.setUTCDate(d.getUTCDate() + 1); } return out; };
const flat = (i: number) => (i < 200 ? 80 + i / 10 : 99 + 4 * Math.abs(((i % 10) / 5) - 1));
eq('cassure du jour : nouveau', todayOf(serie(301, (i) => (i >= 300 ? 110 : flat(i))))?.fresh, true);
const next = todayOf(serie(302, (i) => (i >= 300 ? 110 : flat(i))));
eq('cassure de la veille : plus nouveau', next?.fresh === false || !next?.reasons.some((r) => r.startsWith('sortie par le haut')), true);

eq('5 ans d’historique', closesRange([o('a', '2023-01-01', 1, 1)], now), '5y');
eq('10 ans pour un vieil ordre', closesRange([o('a', '2020-01-01', 1, 1)], now), '10y');
const file = { [MAIN_STATE_KEY]: { currentYear: 2026, a: 1 } }, same = JSON.stringify(file[MAIN_STATE_KEY]);
const mine = '{"a":2}', seen = (at: number, raw: string) => ({ at, sum: sumOf(raw) });
eq('modifié ici seulement : ce navigateur', whichData(mine, file, 5, seen(5, '{"a":0}')), 'browser');
eq('mêmes données : ce navigateur', whichData(same, file, 9, null), 'browser');
eq('mêmes comptes, enregistrés ailleurs depuis : le dossier (historique plus long)', whichData(same, file, 9, seen(5, same)), 'folder');
eq('rien de neuf ici, dossier plus récent : le dossier', whichData(mine, file, 9, seen(5, mine)), 'folder');
eq('changé des deux côtés : question', whichData(mine, file, 9, seen(5, '{"a":0}')), 'ask');
eq('première fois et différent : question', whichData(mine, file, 9, null), 'ask');
eq('navigateur vide : le dossier', whichData(null, file, 9, null), 'folder');
eq('dossier vidé (tout effacer) : ce navigateur', whichData(null, {}, 9, null), 'browser');
console.log(`Corrections de l'audit : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
