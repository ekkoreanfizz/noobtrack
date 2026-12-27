import { breadthOf, carriers, shortCompany, type Closes } from '../../src/breadth';
import { handleSectorBreadth, parseHoldings, parseSpark } from '../../server/sectorBreadth';

let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

// Made-up companies and weights: never State Street's figures here.
eq('noms courts', ['Alpha Inc.', 'Beta Holdings, Inc.', 'Gamma and Company', 'The Delta Company', 'Epsilon & Co.', 'Zeta.com, Inc.', 'Eta Inc. Class A', 'Theta Technologies, Inc.'].map(shortCompany), ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta']);
eq('liste : sans espèces ni ligne vide', parseHoldings([['Fund Name:', 'x'], ['Name', 'Ticker', 'Weight'], ['ALPHA', 'AAA', 6], ['BETA B', 'BB.B', 4], ['US DOLLAR', '-', 0.1], []]), [{ ticker: 'AAA', weight: 6 }, { ticker: 'BB-B', weight: 4 }]);
eq('liste illisible', parseHoldings([['autre', 'page']]), []);
const t = (d: string) => Date.parse(`${d}T14:30:00Z`) / 1000;
eq('cours : jour de New York, trous écartés', parseSpark({ spark: { result: [{ symbol: 'AAA', response: [{ meta: { longName: 'Alpha Inc.', gmtoffset: -18000 }, timestamp: [t('2026-12-22'), t('2026-12-23')], indicators: { quote: [{ close: [10, null] }] } }] }, { symbol: 'VIDE' }] } }), [['AAA', { name: 'Alpha', pts: [['2026-12-22', 10]] }]]);

const pts = (a: number, b: number, end = '2026-12-24'): [string, number][] => [['2026-11-20', a], ['2026-11-24', a], [end, b]];
const map = new Map<string, Closes>([['A', { name: 'A', pts: pts(100, 200) }], ['B', { name: 'B', pts: pts(100, 50) }], ['C', { name: 'C', pts: pts(10, 10) }], ['A2', { name: 'A', pts: pts(100, 200) }]]);
const w = [{ ticker: 'A', weight: 20 }, { ticker: 'B', weight: 10 }, { ticker: 'C', weight: 60 }, { ticker: 'A2', weight: 10 }];
// Starting weights: 10, 20, 60, 5 = 95. Change: (10 + 5 − 10) / 95.
const b = breadthOf(w, map, '2026-11-25', '2026-12-24')!;
eq('hausses, baisses, stable', [b.up, b.down, b.total], [2, 1, 4]);
eq('variation pondérée', b.pct.toFixed(3), (500 / 95).toFixed(3));
eq('deux actions d’une même entreprise réunies', b.lead.map(([n, x]) => [n, x.toFixed(3)]), [['A', (1500 / 95).toFixed(3)]]);
eq('trop de cours manquants : rien', breadthOf([...w, { ticker: 'Z', weight: 1 }], map, '2026-11-25', '2026-12-24'), null);
eq('cours arrêté avant le dernier jour : écarté', breadthOf([{ ticker: 'A', weight: 1 }], new Map([['A', { name: 'A', pts: pts(1, 2, '2026-12-01') }]]), '2026-11-25', '2026-12-24'), null);

const five = (x: number): [string, number][] => ['V', 'W', 'X', 'Y', 'Z'].map((n) => [n, x]);
const say = (pct: number, lead: [string, number][], worst: [string, number][]) => carriers({ up: 1, down: 1, total: 2, pct, lead, worst });
eq('phrase : hausse', say(3, five(0.4), []), 'V, W, X, Y et Z font 67\u00a0% de la hausse.');
eq('phrase : hausse portée par cinq', say(1, five(0.4), []), 'Sans V, W, X, Y et Z, l’indice aurait baissé.');
eq('phrase : baisse', say(-4, [], five(-0.4)), 'V, W, X, Y et Z font 50\u00a0% de la baisse.');
eq('phrase : presque rien', say(0.1, five(0.4), five(-0.4)), null);

void (async () => {
  eq('demande incomplète', (await handleSectorBreadth({ last: 'x', from: {} })).status, 400);
  console.log(`v45 : ${ok} OK, ${ko} KO`); if (ko) process.exit(1);
})();
