import { readFileSync } from 'node:fs';
import { valuesOf, newest } from '../../server/balance';
import { newerFiling, newerReport, noticeKind, parseSec, parseSheets, type Sheet } from '../../server/balanceSources';
import { amount, owes, owns, perShare } from '../../src/balance';

// « Son bilan »: the last accounts or none, and boxes that add up. Made-up figures, except `bilans.json` (official reports).
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const sheet = (x: Partial<Sheet> = {}): Sheet => ({ end: '2026-06-30', currency: 'EUR', source: 'yahoo', total: 1000, equity: 400, minority: 100, currentAssets: 600, cash: 100, inventory: 200, receivables: 250, property: 150, goodwill: 120, intangibles: 30, currentLiabilities: 300, payables: 180, debtShort: 50, debtLong: 150, shares: 10, ...x });

// Yahoo: a half-year later than the last year is the one kept.
const serie = (type: string, l: [string, number][]) => ({ meta: { type: [type] }, [type]: l.map(([asOfDate, raw]) => ({ asOfDate, currencyCode: 'EUR', reportedValue: { raw } })) });
const y = parseSheets({ timeseries: { result: [serie('annualTotalAssets', [['2025-12-31', 900]]), serie('annualStockholdersEquity', [['2025-12-31', 380]]), serie('annualOrdinarySharesNumber', [['2025-12-31', 10]]), serie('quarterlyTotalAssets', [['2025-12-31', 900], ['2026-06-30', 1000]]), serie('quarterlyStockholdersEquity', [['2026-06-30', 400]]), serie('quarterlyOrdinarySharesNumber', [['2026-06-30', 10]]), serie('quarterlyGoodwillAndOtherIntangibleAssets', [['2026-06-30', 150]])] } });
eq('Yahoo : le semestre passe devant l’année', [y.last?.end, y.last?.total, y.yearEnd, y.currency], ['2026-06-30', 1000, '2025-12-31', 'EUR']);
eq('Yahoo : la courbe ne garde que les années', y.years, [{ end: '2025-12-31', book: 38 }]);
eq('le rapport officiel passe devant s’il est plus récent', [newest(sheet({ end: '2026-09-30', source: 'rapport' }), sheet())?.source, newest(sheet({ end: '2025-12-31', source: 'rapport' }), sheet())?.source], ['rapport', 'yahoo']);

// SEC
const f = (val: number, end = '2026-09-26', form = '10-K') => ({ units: { USD: [{ end, val, filed: '2026-10-30', form }] } });
const sec = parseSec({ facts: { 'us-gaap': { Assets: { units: { USD: [{ end: '2026-06-27', val: 90, filed: '2026-07-30', form: '10-Q' }, { end: '2026-09-26', val: 100, filed: '2026-10-30', form: '10-K' }] } }, StockholdersEquity: f(40), AssetsCurrent: f(50), Goodwill: f(9, '2026-06-27') }, dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2026-10-16', val: 7, filed: '2026-10-30' }] } } } } });
eq('SEC : le dernier jour, sans ligne d’un autre trimestre', [sec?.end, sec?.total, sec?.equity, sec?.goodwill ?? null, sec?.shares], ['2026-09-26', 100, 40, null, 7]);
const filings = { form: ['8-K', '10-Q', '10-K'], reportDate: ['2026-12-17', '2026-08-31', '2026-05-31'], filingDate: ['2026-12-17', '2026-10-01', '2026-07-20'], items: ['2.02,9.01', '', ''] };
eq('SEC : résultats annoncés après', newerFiling(filings, '2026-08-31'), '2026-12-17');
eq('SEC : annonce de ce même trimestre, rien de plus récent', newerFiling({ form: ['8-K', '10-Q'], reportDate: ['2026-10-29', '2026-09-26'], filingDate: ['2026-10-29', '2026-10-30'], items: ['2.02', ''] }, '2026-09-26'), null);
eq('SEC : trimestre déposé après', newerFiling({ form: ['10-Q'], reportDate: ['2026-08-31'], filingDate: ['2026-10-01'] }, '2026-05-31'), '2026-10-01');

// French register
const priv = 'Informations privilégiées / Communiqué sur comptes, résultats', half = "Rapports financiers et d'audit semestriels/examens réduits", n = (date: string, title: string, type = priv) => ({ date, title, type });
eq('registre : la sorte d’annonce', [n('', 'Résultats semestriels 2026'), n('', 'Résultats annuels 2025/26'), n('', 'Chiffre d’affaires du 3e trimestre'), n('', 'Rapport', half), n('', 'Actualisation du document', 'Document de référence')].map(noticeKind), ['half', 'year', null, 'half', null]);
eq('registre : semestre paru, Yahoo en retard', newerReport([n('2026-07-28', 'Résultats semestriels 2026')], '2025-12-31', '2025-12-31', '2026-08-01'), '2026-07-28');
eq('registre : rien de plus récent', newerReport([n('2026-07-28', 'Résultats semestriels 2026')], '2026-06-30', '2025-12-31', '2026-08-01'), null);
eq('registre : exercice clos fin août', newerReport([n('2026-11-24', 'Résultats annuels 2025/26')], '2025-08-31', '2025-08-31', '2026-12-29'), '2026-11-24');
eq('registre : délai légal dépassé sans annonce reconnue', newerReport([], '2025-12-31', '2025-12-31', '2026-10-15'), 'due');

// The three values
const v = (s: Sheet, yy: typeof y | null = null) => { const r = valuesOf(s, yy, [], 'X', 1, 'EUR')!; return [r.book, r.tangible, r.graham]; };
eq('comptable, tangible, Graham', v(sheet()), [40, 25, 0]);
eq('Graham : actif à moins d’un an, moins les dettes et la part des autres associés', v(sheet({ currentAssets: 900 }))[2], 30);
eq('banque : pas de Graham', v(sheet({ currentAssets: undefined }))[2], null);
eq('nombre d’actions loin de Yahoo : celui de Yahoo', v(sheet({ shares: 5 }), y)[0], 40);
eq('SEC, marques oubliées le même jour : tangible non dit', v(sheet({ source: 'sec', intangibles: undefined, goodwill: 50 }), y)[1], null);
eq('SEC, rachat depuis le dernier bilan de Yahoo : tangible dit', v(sheet({ source: 'sec', end: '2026-09-30', goodwill: 300, intangibles: 60 }), y)[1], 4);
eq('sans nombre d’actions : rien', valuesOf(sheet({ shares: undefined }), null, [], 'X', 1, 'EUR'), null);

// The boxes of the card
const whole = (g: { v: number; parts: { v: number }[] }[]) => g.map((x) => [x.v, x.parts.reduce((s, p) => s + p.v, 0)]);
eq('ce qu’elle possède : le compte y est', whole(owns(sheet())), [[600, 600], [400, 400]]);
eq('comment c’est financé : le compte y est', whole(owes(sheet())), [[500, 500], [300, 300], [200, 200]]);
eq('lignes plus grandes que leur total : le total seul', owns(sheet({ cash: 700 }))[0].parts, [{ label: 'Total', v: 600 }]);
eq('banque : un seul bloc', [owns(sheet({ currentAssets: undefined })).length, owes(sheet({ currentLiabilities: undefined })).map((g) => g.v)], [1, [500, 500]]);
eq('argent propre sous zéro : dit, sans case', [owes(sheet({ equity: -200, minority: 0 }))[0].v, owes(sheet({ equity: -200, minority: 0 }))[0].parts.length], [-200, 0]);
eq('valeurs en euros, comme le cours', perShare({ sheet: sheet({ currency: 'USD' }), values: { book: 10, tangible: null, graham: -4, currency: 'USD' }, years: [{ end: '2025-12-31', book: 8 }], toEur: 0.5 }), { book: 5, tangible: null, graham: -2, years: [{ end: '2025-12-31', v: 4 }, { end: '2026-06-30', v: 5 }] });
eq('montants', [amount(5.4e9, 'EUR'), amount(918e6, 'USD'), amount(3136.9e9, 'EUR')].map((x) => x.replace(/\s/g, ' ')), ['5,40 Md€', '918 M$', '3 137 Md€']);

// The reports read by hand: every sheet must add up.
const kept = (JSON.parse(readFileSync('bilans.json', 'utf8')) as { bilans: Record<string, Sheet> }).bilans;
for (const [s, b] of Object.entries(kept)) {
  const fits = [...owns(b), ...owes(b)].every((g) => !g.parts.some((p) => p.label === 'Total')), debts = b.total - b.equity - b.minority;
  eq(`bilans.json ${s}`, [b.source, fits, b.currentAssets! < b.total, b.currentLiabilities! <= debts, /^20\d\d-\d\d-\d\d$/.test(b.end), b.url?.startsWith('https://echanges.dila.gouv.fr/OPENDATA/AMF/')], ['rapport', true, true, true, true, true]);
}
console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
