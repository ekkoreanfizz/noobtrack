import { mergeReports, parseReport } from '../../server/companyFacts';
import { altman, debtYears, perHistory, piotroski, sharesOf, type YearFigures } from '@/company';
import { companyPoints } from '@/companyPoints';
import type { Candle } from '@/priceStats';

// 1.8.0 : fiche Entreprise, sur un rapport fictif au format xBRL-JSON (format vérifié sur un vrai rapport ESEF).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};
let id = 0;
const fact = (concept: string, period: string, value: number, unit = 'iso4217:EUR', extra: Record<string, string> = {}) => [`f${id++}`, { value: Number.isInteger(value) ? `${value}.0` : String(value), decimals: -5, dimensions: { concept: `ifrs-full:${concept}`, entity: 'scheme:TEST', period, unit, ...extra } }];
const Y = (y: number) => `${y}-01-01T00:00:00/${y + 1}-01-01T00:00:00`, I = (y: number) => `${y + 1}-01-01T00:00:00`;
const report = (y: number, k: number) => ({ documentInfo: {}, facts: Object.fromEntries([
  fact('RevenueFromContractsWithCustomers', Y(y), 1000 * k), fact('RevenueFromContractsWithCustomers', Y(y - 1), 950 * k),
  fact('ProfitLossFromOperatingActivities', Y(y), 150 * k), fact('ProfitLossAttributableToOwnersOfParent', Y(y), 100 * k), fact('ProfitLoss', Y(y), 110 * k),
  fact('ProfitLossAttributableToOwnersOfParent', Y(y - 1), 90 * k),
  fact('BasicEarningsLossPerShare', Y(y), 2 * k, 'iso4217:EUR/xbrli:shares'), fact('BasicEarningsLossPerShare', Y(y - 1), 1.8 * k, 'iso4217:EUR/xbrli:shares'),
  fact('CashFlowsFromUsedInOperatingActivities', Y(y), 140 * k), fact('AdjustmentsForDepreciationAndAmortisationExpense', Y(y), 50 * k),
  fact('Assets', I(y), 2000 * k), fact('Assets', I(y - 1), 1900 * k), fact('Equity', I(y), 900 * k),
  fact('CurrentAssetsOtherThanAssetsOrDisposalGroupsClassifiedAsHeldForSaleOrAsHeldForDistributionToOwners', I(y), 600 * k),
  fact('CurrentLiabilitiesOtherThanLiabilitiesIncludedInDisposalGroupsClassifiedAsHeldForSale', I(y), 500 * k),
  fact('LongtermBorrowings', I(y), 300 * k), fact('CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings', I(y), 100 * k), fact('CashAndCashEquivalents', I(y), 120 * k),
  // A segment figure (other dimension) and a quarter must be left out.
  fact('RevenueFromContractsWithCustomers', Y(y), 1, 'iso4217:EUR', { 'ifrs-full:SegmentsAxis': 'x' }), fact('RevenueFromContractsWithCustomers', `${y}-01-01T00:00:00/${y}-04-01T00:00:00`, 2),
]) });
const r24 = parseReport(report(2024, 1));
eq('rapport : deux années', r24.years.map((y) => y.end), ['2023-12-31', '2024-12-31']);
eq('rapport : monnaie', r24.currency, 'EUR');
const y24 = r24.years[1];
eq('CA (pas le segment ni le trimestre)', y24.revenue, 1000);
eq('bénéfice part du groupe', y24.netIncome, 100);
eq('BPA', y24.eps, 2);
eq('actif courant (variante « autres que… »)', y24.currentAssets, 600);
eq('amortissements', y24.da, 50);
eq('dette nette en années', debtYears(y24), 280 / 200);
eq('nombre d’actions', sharesOf(y24), 50);
const merged = mergeReports([parseReport(report(2023, 0.9)).years, r24.years]);
eq('fusion : 3 années', merged.map((y) => y.end), ['2022-12-31', '2023-12-31', '2024-12-31']);
eq('fusion : le rapport récent gagne', merged[1].revenue, 950);
const p = piotroski(merged[2], merged[1]);
eq('Piotroski : tests comptés', p.out, 9); if (p.out !== 9) console.log(p.tests.filter((t) => t.ok === null).map((t) => t.label), JSON.stringify(merged[1]));
eq('Piotroski : bénéfice positif', p.tests[0].ok, true);
eq('Piotroski : argent gagné > bénéfice', p.tests[3].ok, true);
eq('Altman sans réserves = rien', altman(y24, 5000), undefined);
eq('Altman avec réserves', altman({ ...y24, retained: 400, liabilities: 1100 }, 2200) ?? 0, 1.2 * 100 / 2000 + 1.4 * 400 / 2000 + 3.3 * 150 / 2000 + 0.6 * 2200 / 1100 + 1000 / 2000, 1e-9);
const candles: Candle[] = [];
for (let d = new Date('2024-01-01T12:00:00Z'); d <= new Date('2024-12-31T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) candles.push({ date: d.toISOString().slice(0, 10), close: 30, high: 30, low: 30, volume: null });
eq('PER moyen de l’année', perHistory(merged, candles), [{ end: '2024-12-31', per: 15 }]);
const rising: YearFigures[] = [2020, 2021, 2022, 2023, 2024].map((y, i) => ({ end: `${y}-12-31`, revenue: 1000 * 1.08 ** i, opIncome: 180 * 1.08 ** i, netIncome: 100, cfo: 130, eps: 2 * 1.1 ** i }));
const pts = companyPoints(rising);
eq('point fort : ventes en hausse', pts.strong.some((s) => s.startsWith('Ventes en hausse 4 années de suite (+8,0')), true);
eq('point fort : marge élevée', pts.strong.some((s) => s.startsWith('Marge d’exploitation élevée')), true);
eq('pas de point faible', pts.weak, []);
console.log(`v15 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
