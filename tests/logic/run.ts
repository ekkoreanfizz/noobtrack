import { brokerFee } from '@/fees';
import { operationsCsv } from '@/csvExport';
import { annuity, currentRemaining, loanEnd, syncCredits } from '@/realEstate';
import { parseEcbXml } from '../../server/fx';
import { computeIncomeTax, computePer, computeDons66 } from '@/tax';
import { embeddedRates, taxParamsFrom } from '@/rates';
import { defaultTaxParams, demoYearState, defaultYearState } from '@/defaults';
import { portfolioTotals } from '@/positions';
import { isTtfSubject, TTF_ISINS } from '@/data/ttf2026';
import { peaStatus, taxedAtSale, yearsSince } from '@/envelopeTax';
import { fr, pct, qty, plural } from '@/format';
import { breakdown, exposureOf, upgradeLegacyExposure, pieSlices, presetForIsin, INDEX_PRESETS, UNKNOWN } from '@/exposure';
import { computePositions, orderCashDelta } from '@/positions';
import { dailyPerformance, periodStart, rebase, yearRows } from '@/dailyPerformance';
import { contractTradeFee, feesOf } from '@/contracts';
import { pelRate, pelEnd } from '@/savingsRules';
import { project } from '@/components/Projection';
import { sectorFromYahoo, countryFromIsin } from '@/exposure';
import { readFileSync } from 'node:fs';
import { closest, parseListed } from '../../server/isin';
import { parseCandles } from '../../server/priceHistory';
import { trendLines } from '@/chartTrends';
import { toWeekly } from '@/chartPatterns';
import { knownIsin } from '@/useIsins';
import { parseJustEtf, yahooSymbolsFromListings } from '../../server/justetf';
import { mapWeights, parsePasted, countryName, sectorName, OTHER_COUNTRIES } from '@/fundNames';
import { needsFetch, fundSource } from '@/fundFetch';
import { assetClass, isCommodity, currentAllocation } from '@/allocation';
import { readXlsx } from '@/import/xlsxRead';
import { sortBy } from '@/components/SortHeader';
import { savedInYear } from '@/wealth';
import { buildRecap, moodOf, tagOf, benchFor, explainLine, cleanName } from '@/recap';
import { kindOf, newsOfDay } from '@/newsKind';
import { parseGoogleNews, searchName, isFinanceSource } from '../../server/market';
import { yearTotals, regularity, growth, tagsFor } from '@/dividendStats';
import { projectDividends } from '@/dividendProjection';
import { fetchChartQuote, futuresChange, previousDayClose, previousDayMissing } from '../../server/stockQuotes';
import { nextContracts, sameContract } from '../../server/futuresContract';
import { parseValuablesTable, mergeImport } from '@/import/valuablesImport';
import { valuablesTotals, isStale, withEstimate, currentValue } from '@/valuables';
import { wealthTotals } from '@/wealth';
import { nextZoom, uiZoomFor } from '@/uiZoom';
import { axisDate, dayMonth, monthTicks, periodWords } from '@/chartDates';
let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' ? Math.abs((got as number) - want) <= tol : got === want;
  pass ? ok++ : ko++;
  console.log(`${pass ? 'OK ' : 'KO '} ${name} → ${JSON.stringify(got)}${pass ? '' : ` (attendu ${JSON.stringify(want)})`}`);
};
// Year written here: with today's date, the PER caps would change every 1 January and the checks below with them.
const P = taxParamsFrom(embeddedRates, 2026);
// 1. Impôt 2026, 45 000 € salarié, 1 part
const ir = computeIncomeTax(45000, P, 'salarie', 1);
eq('abattement 10 %', ir.abattement, 4500);
eq('impôt brut 45 000 € / 1 part', ir.impotBrut, (29579 - 11600) * 0.11 + (40500 - 29579) * 0.30);
eq('pas de décote à ce niveau', ir.decote, 0);
eq('TMI', ir.tmi, 30);
// plafond / plancher abattement
eq('abattement plancher 509 €', computeIncomeTax(3000, P, 'salarie', 1).abattement, 509);
eq('abattement plafond 14 555 €', computeIncomeTax(200000, P, 'salarie', 1).abattement, 14555);
// 2. Décote : exemple economie.gouv couple, impôt brut 2 250 € → décote 465 €
{
  const p = { ...P };
  // find income giving brut ≈ 2250 for 2 parts: solve on quotient
  const q = 11600 + 1125 / 0.11; // per part tax 1125
  const r = computeIncomeTax(0, p, 'reel_controlee', 2, -2 * q);
  eq('impôt brut construit 2 250 €', r.impotBrut, 2250, 0.5);
  eq('décote couple (exemple officiel 465 €)', r.decote, 1483 - 0.4525 * 2250, 0.5);
}
// 3. PER : 4 000 € versés à 45 000 €
const per = computePer(4000, 45000, P, 'salarie', 1);
eq('plafond PER = plancher 4 710 € (10 % de 40 500 = 4 050)', per.cap, 4710);
eq('économie PER = écart réel d’impôt', per.reduction, 1200, 0.01);
// PER qui fait changer de tranche
const per2 = computePer(5000, 36000, P, 'salarie', 1);
const sans = computeIncomeTax(36000, P, 'salarie', 1).impotFinal, avec = computeIncomeTax(36000, P, 'salarie', 1, per2.deductible).impotFinal;
eq('économie PER à cheval sur 2 tranches = écart réel', per2.reduction, sans - avec);
console.log(`   (ancienne méthode TMI × versement : ${(per2.deductible * 0.30).toFixed(2)} € ; réelle : ${per2.reduction.toFixed(2)} €)`);
// 4. Dons 66 % plafond 20 % du revenu imposable
eq('plafond dons 66 % sur 40 500 €', computeDons66(10000, 40500, P).plafond, 8100);
// 5. Paramètres 2026
eq('prélèvements sociaux', P.socialContrib, 18.6); eq('plafond dons 75 %', P.dons75Cap, 2000); eq('PER plancher', P.perCapMin, 4710);
// Versements de 2027 : 10 % et 80 % du plafond de la Sécurité sociale 2026 (48 060 €).
{
  const p27 = taxParamsFrom(embeddedRates, 2027);
  eq('PER plancher 2027', p27.perCapMin, 4806); eq('PER plafond 2027', p27.perCapMax, 38448);
  eq('PER : réglages par défaut = ceux de l’année en cours', defaultTaxParams().perCapMin, taxParamsFrom(embeddedRates, new Date().getFullYear()).perCapMin);
}
// 6. Positions : tes 8 lignes PEA
const H: [string, string, number, number, number][] = [['World', 'CW8', 80, 40.99, 40.93], ['Insurance', 'INS', 17, 90.65, 105.2], ['Saint-Gobain', 'SGO.PA', 16, 77.46, 75.08], ['CAC 40', 'CACC.PA', 25, 41.79, 42.69], ['EM', 'PAEEM.PA', 25, 32.43, 33.52], ['BESI', 'BESI.AS', 5, 154.52, 142.7], ['Veolia', 'VIE.PA', 15, 33.47, 36.37], ['Eau', 'AWAT.PA', 15, 32.5, 34.36]];
const st = { brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA' as const, cash: 2498.08 }], brokerOrders: H.map(([n, t, q, pr], i) => ({ id: String(i), date: '2026-06-02', side: 'buy' as const, ticker: t, name: n, qty: q, price: pr, envelopeId: 'pea', fees: 0, ttf: 0 })), holdings: H.map(([n, t, q, pr, px], i) => ({ id: String(i), name: n, ticker: t, sectors: [], type: 'ETF' as const, qty: q, pru: pr, price: px, dividend: 0, envelopeId: 'pea' })) };
const pf = portfolioTotals(st);
eq('valeur des titres', pf.stocksValue, 9943.78); eq('coût', pf.stocksCost, 9677.26); eq('plus-value (titres seuls)', pf.pnl, 266.52); eq('performance %', pf.pnlPct, 2.754, 0.001); eq('valeur totale avec liquidités', pf.totalValue, 12441.86);
// 7. TTF
eq('liste TTF : 121 sociétés', TTF_ISINS.size, 121);
eq('Veolia soumise à la TTF', isTtfSubject('FR0000124141'), true); eq('Saint-Gobain soumise', isTtfSubject('FR0000125007'), true);
eq('ETF Amundi World (FR0010756098) non soumis', isTtfSubject('FR0010756098'), false); eq('BESI (NL0012866412) non soumis', isTtfSubject('NL0012866412'), false); eq('sans ISIN : pas de TTF', isTtfSubject(''), false);
// 8. PEA
eq('vente dans un PEA non imposée', taxedAtSale({ kind: 'PEA' }), false); eq('vente sur CTO imposée', taxedAtSale({ kind: 'CTO' }), true);
eq('âge PEA', yearsSince('2019-03-01', new Date('2026-12-09')), 7);
console.log('   ', peaStatus({ kind: 'PEA', openedOn: '2019-03-01' }, 18.6)); console.log('   ', peaStatus({ kind: 'PEA', openedOn: '2024-03-01' }, 18.6)); console.log('   ', peaStatus({ kind: 'PEA' }, 18.6));
// 9. Formats
eq('fr', fr(1234.5, 2), '1 234,50'); eq('pct', pct(2.754, 2), '+2,75 %'); eq('qty 80', qty(80), '80'); eq('qty 0,5', qty(0.5), '0,5'); eq('pluriel 1', plural(1, 'enveloppe'), '1 enveloppe'); eq('pluriel 3', plural(3, 'position'), '3 positions');
// 10. Démarrage vide / exemple cohérent
const empty = defaultYearState(2026);
eq('vide : aucun livret', empty.savingsAccounts.length, 0); eq('vide : aucun bien', empty.realEstateAssets.length, 0); eq('vide : aucune enveloppe bourse', empty.brokerEnvelopes.length, 0); eq('vide : aucun revenu', empty.incomeSources.length, 0); eq('vide : aucune dépense', empty.budgetExpenses.length, 0);
const demo = demoYearState(2026); const dpf = portfolioTotals(demo);
eq('exemple : toutes les lignes ont un ordre', dpf.positions.length, demo.holdings.length);
// ── Étape 2 : exposition ──
for (const p of INDEX_PRESETS) {
  const ss = Object.values(p.sectors).reduce((a, b) => a + b, 0), cs = Object.values(p.countries).reduce((a, b) => a + b, 0);
  // A factsheet rounded to whole percents can add up to 101 % (complete() rescales it to 100).
  eq(`${p.label} secteurs ≈ 100 %`, ss, 100, 1.01); eq(`${p.label} pays ≈ 100 %`, cs, 100, 1.01);
}
eq('ISIN DCAM → MSCI World', presetForIsin('fr001400u5q4')?.id, 'msci-world');
eq('ISIN inconnu → rien', presetForIsin('FR0000000000'), undefined);
const posD = computePositions(demo);
const sec = breakdown(posD, demo.holdings, 'sectors'), cty = breakdown(posD, demo.holdings, 'countries');
const totV = posD.reduce((a, p) => a + p.value, 0);
eq('secteurs : somme = valeur totale (pas de double compte)', sec.reduce((a, s) => a + s.value, 0), totV, 0.01);
eq('pays : somme = valeur totale', cty.reduce((a, s) => a + s.value, 0), totV, 0.01);
const etf = posD.find((p) => p.name === 'Amundi MSCI World')!;
eq('ETF World : 72,85 % de sa valeur aux États-Unis', cty.find((c) => c.name === 'États-Unis')!.value, etf.value * 0.7285, 0.01);
eq('exemple : rien en Non renseigné', sec.some((s) => s.name === UNKNOWN), false);
const leg = upgradeLegacyExposure({ id: 'x', name: 'X', ticker: 'X', sectors: ['ETF'], type: 'Action', qty: 1, pru: 1, price: 1, dividend: 0 });
eq('ancien « Action » tagué ETF → ETF', leg.type, 'ETF');
const leg2 = upgradeLegacyExposure({ id: 'x', name: 'X', ticker: 'X', sectors: ['Tech', 'Environnement'], regions: ['France'], type: 'Action', qty: 1, pru: 1, price: 1, dividend: 0 });
eq('ancien Tech → Technologie', leg2.sector, 'Technologie'); eq('ancien France seul → France', leg2.country, 'France');
const leg3 = upgradeLegacyExposure({ id: 'x', name: 'X', ticker: 'X', sectors: ['Environnement'], regions: ['Europe', 'France'], type: 'Action', qty: 1, pru: 1, price: 1, dividend: 0 });
eq('Environnement sans équivalent → non renseigné', exposureOf(leg3).sectors[UNKNOWN], 100);
eq('composition partielle → reste en Non renseigné', exposureOf({ ...leg, exposure: { sectors: { Finance: 60 }, countries: { France: 100 } } }).sectors[UNKNOWN], 40);
eq('composition > 100 → ramenée à 100', exposureOf({ ...leg, exposure: { sectors: { Finance: 80, Industrie: 80 }, countries: {} } }).sectors.Finance, 50);
const ps = pieSlices(cty, ['a','b','c'], 2);
eq('camembert : regroupement « Autres »', ps[2].name.startsWith('Autres'), true);
eq('camembert : total conservé', ps.reduce((a, s) => a + s.value, 0), totV, 0.01);
// Titres en dollars (CTO)
{
  const buy = { id: 'u1', date: '2026-12-09', side: 'buy' as const, ticker: 'AAPL', name: 'Apple', qty: 3, price: 195.40 / 1.0865, envelopeId: 'cto', fees: 0, ttf: 0, currency: 'USD' as const, priceCcy: 195.40, fxRate: 1.0865 };
  const h = { id: 'h', name: 'Apple', ticker: 'AAPL', sectors: [], type: 'Action' as const, qty: 3, pru: 0, price: 201.10 / 1.09, dividend: 0, envelopeId: 'cto', currency: 'USD' as const, priceCcy: 201.10 };
  const [p] = computePositions({ brokerOrders: [buy], holdings: [h] });
  eq('USD : coût en €', p.cost, 539.53);
  eq('USD : valeur en €', p.value, 553.49);
  eq('USD : plus-value en €', p.pnl, 13.96);
  eq('USD : prix moyen en $', p.avgCostCcy, 195.40);
  eq('USD : effet de change', p.fxEffect, -1.78);
  const sell = { ...buy, id: 'u2', date: '2026-12-10', side: 'sell' as const, qty: 1, priceCcy: 201.10, price: 201.10 / 1.09, fxRate: 1.09 };
  const [p2] = computePositions({ brokerOrders: [buy, sell], holdings: [h] });
  eq('USD après vente : 2 titres', p2.qty, 2);
  eq('USD après vente : prix moyen $ inchangé', p2.avgCostCcy, 195.40);
  eq('USD après vente : coût € proportionnel', p2.cost, 539.53 * 2 / 3);
}
{
  const xml = "<gesmes:Envelope><Cube><Cube time='2026-12-07'><Cube currency='USD' rate='1.0865'/><Cube currency='JPY' rate='162.10'/></Cube></Cube></gesmes:Envelope>";
  const r = parseEcbXml(xml);
  eq('BCE : date', r?.date, '2026-12-07');
  eq('BCE : USD', r?.rates.USD, 1.0865, 0.00001);
  eq('BCE : fichier vide → rien', parseEcbXml('<x/>'), null);
}
{
  const b = { id: 'x', date: '2026-12-09', side: 'buy' as const, ticker: 'AAPL', name: 'Apple', qty: 3, price: 201.10 / 1.0865, envelopeId: 'c', fees: 5.32, ttf: 0, currency: 'USD' as const, priceCcy: 201.10, fxRate: 1.0865 };
  eq('compte $ : achat débite 603,30 $ + frais en $', orderCashDelta(b), -(603.30 + 5.32 * 1.0865));
  eq('compte $ : vente crédite montant − frais', orderCashDelta({ ...b, side: 'sell' }), 603.30 - 5.32 * 1.0865);
  eq('compte € : achat', orderCashDelta({ ...b, currency: undefined, priceCcy: undefined, fxRate: undefined, price: 100, qty: 2, fees: 1 }), -201);
  eq('retrait en $', orderCashDelta({ ...b, ticker: 'DEPOT', name: 'Retrait', side: 'sell', qty: 1, priceCcy: 100, fees: 0 }), -100);
  eq('apport en €', orderCashDelta({ ...b, ticker: 'DEPOT', name: 'Apport', qty: 1, price: 50, currency: undefined, priceCcy: undefined, fees: 0 }), 50);
}
{
  const a = { id: 'a', name: 'Appartement', kind: 'Résidence principale' as const, estimatedValue: 264000, purchasePrice: 230000, purchaseDate: '2022-05-01', monthlyRent: 0, monthlyCharges: 120, loanInitialCapital: 200000, loanRate: 1.5, loanDurationMonths: 300, loanMonthlyPayment: 799.87, loanMonthlyInsurance: 30, remainingCredit: 0, loanStart: '2022-05' };
  const dec = new Date(2026, 11, 9);
  eq('immo : mensualité 200 k€ 1,5 % 25 ans', annuity(200000, 1.5, 300), 799.87);
  eq('immo : restant dû au 1/12/2026 (55 échéances)', currentRemaining(a, dec), 168713.39, 1);
  eq('immo : fin du crédit', loanEnd(a), '2047-05');
  eq('immo : un mois plus tard', currentRemaining(a, new Date(2027, 0, 5)), 168124.41, 1);
  eq('immo : correction reprise telle quelle ce mois-ci', currentRemaining({ ...a, creditCheckpoint: { date: '2026-12-01', value: 170000 } }, dec), 170000);
  eq('immo : correction amortie le mois suivant', currentRemaining({ ...a, creditCheckpoint: { date: '2026-12-01', value: 170000 } }, new Date(2027, 0, 2)), 170000 - (799.87 - 170000 * 0.015 / 12), 0.01);
  eq('immo : crédit fini → 0', currentRemaining({ ...a, loanStart: '1990-01' }, dec), 0);
  eq('immo : sans crédit → 0', currentRemaining({ ...a, loanInitialCapital: 0, loanMonthlyPayment: 0 }, dec), 0);
  const legacy = { ...a, loanStart: undefined, remainingCredit: 150000 };
  const synced = syncCredits({ realEstateAssets: [legacy] } as never, dec) as unknown as { realEstateAssets: typeof a[] };
  eq('immo : ancienne saisie gardée', synced.realEstateAssets[0].remainingCredit, 150000);
}
{
  const disc = { id: 'd', name: 'Découverte', tiers: [{ upTo: 500, fixedFee: 1.99, pctAfter: 0.6 }], etfTiers: [{ upTo: 500, fixedFee: 0, pctAfter: 0 }], ttfRate: 0.4, custodyFee: 0, monthlyFee: 0, inactivityFee: 0, isPreset: true };
  const classic = { ...disc, tiers: [{ upTo: 1000, fixedFee: 5.5, pctAfter: 0.48, minFee: 8.95 }] };
  eq('frais Découverte 300 € → 1,99', brokerFee(disc, 300), 1.99);
  eq('frais Découverte 1 000 € (CTO) → 6,00', brokerFee(disc, 1000, { envKind: 'CTO' }), 6);
  eq('frais Découverte 1 000 € (PEA, plafond 0,5 %) → 5,00', brokerFee(disc, 1000, { envKind: 'PEA' }), 5);
  eq('frais Découverte 300 € PEA (1,99 > 0,5 % = 1,50) → 1,50', brokerFee(disc, 300, { envKind: 'PEA' }), 1.5);
  eq('frais Classic 1 200 € → min 8,95', brokerFee(classic, 1200), 8.95);
  eq('frais Classic 5 000 € → 24', brokerFee(classic, 5000), 24);
  eq('ETF maison → 0', brokerFee(disc, 2000, { etf: true }), 0);
}
{
  const csv = operationsCsv({ brokerEnvelopes: [{ id: 'p', name: 'PEA', kind: 'PEA', cash: 0 }], brokerOrders: [{ id: 'o', date: '2026-06-01', side: 'buy', ticker: 'CW8.PA', name: 'Amundi; World', qty: 2, price: 500, envelopeId: 'p', fees: 5, ttf: 0 }], savingsAccounts: [{ id: 'la', name: 'Livret A' }], savingsDeposits: [{ id: 'd', date: '2026-03-01', accountId: 'la', amount: 200 }] } as never);
  const lines = csv.split('\r\n');
  eq('csv : en-tête + 2 lignes triées par date', lines.length === 3 && lines[1].startsWith('2026-03-01;Livret A;Versement'), true);
  eq('csv : achat −1 005,00 et nom entre guillemets', lines[2].includes('"Amundi; World"') && lines[2].includes(';-1005,00;'), true);
}

{
  // Année par année, lue sur la courbe : 10 titres à 100 € en janvier 2025, 110 fin 2025, + 10 à 110 en mars 2026, 121 fin 2026
  const o = (id: string, date: string, q: number, p: number, extra = {}) => ({ id, date, side: 'buy' as const, ticker: 'X.PA', name: 'X', qty: q, price: p, envelopeId: 'e', fees: 0, ttf: 0, ...extra });
  const c = new Map([['2025-01-10', 100], ['2025-12-31', 110], ['2026-03-05', 110], ['2026-12-09', 121]]);
  const idx = new Map([['2025-01-10', 1000], ['2025-12-31', 1200], ['2026-12-09', 1320]]);
  const r = yearRows(dailyPerformance({ orders: [o('a', '2025-01-10', 10, 100), o('b', '2026-03-05', 10, 110)], closes: new Map([['X.PA', c]]) }).perf, idx);
  eq('année 2025 = +10 %', r[0].pct, 10);
  eq('année 2026 = +10 % (versement non compté)', r[1].pct, 10);
  eq('cumulé = +21 %', r[1].cumulativePct, 21);
  eq('indice par année et cumulé', JSON.stringify([r[0].bench, r[1].bench, r[1].benchCumul].map((x) => Math.round(x!))), JSON.stringify([20, 10, 32]));
  eq('première année entamée', JSON.stringify([r[0].partial, r[0].from, r[1].partial]), JSON.stringify([true, '2025-01-10', false]));
  // Un seul achat dans l'année (100,10 €, cours 73,16) : la vraie perte, −26,9 %, pas −30,4 %
  const s = yearRows(dailyPerformance({ orders: [o('s', '2025-03-10', 10, 100.1)], closes: new Map([['X.PA', new Map([['2025-03-10', 99], ['2025-06-10', 90], ['2026-01-05', 73.16]])]]) }).perf, undefined);
  eq('un achat en cours d’année : vraie perte', s[1].cumulativePct, (73.16 / 100.1 - 1) * 100);
  const f = yearRows(dailyPerformance({ orders: [o('c', '2026-12-01', 10, 100, { fees: 10 })], closes: new Map([['X.PA', new Map([['2026-12-01', 100]])]]) }).perf, undefined);
  eq('frais comptés dans la performance', f[0].pct, (1000 / 1010 - 1) * 100);
  // Ordre plus vieux que les cours connus : pas de saut au premier point
  const old = dailyPerformance({ orders: [o('v', '2010-01-10', 10, 20)], closes: new Map([['X.PA', c]]) });
  eq('achat plus vieux que l’historique : pas de saut', old.perf[0].index, 1);
}
{
  eq('projection 0 % : 1 000 + 12 × 100', project(1000, 100, 0, 1)[1].value, 2200);
  eq('projection 10 % sur 1 an', project(1000, 0, 10, 1)[1].value, 1100);
  eq('projection : versé 20 ans', project(0, 100, 5, 20)[20].paid, 24000);
  { const r = project(24052, 500, 5, 30)[30]; eq('projection 30 ans : valeur', Math.round(r.value), 511639); eq('projection 30 ans : intérêts simples', Math.round(r.simple), 170703); eq('projection 30 ans : composés', Math.round(r.value - r.paid - r.simple), 136884); }
  eq('1 an à 10 % : pas encore d’intérêts composés', Math.round(project(1000, 0, 10, 1)[1].value - 1000 - project(1000, 0, 10, 1)[1].simple), 0);
  eq('PEL ouvert le 15/03/2024 → 2,25 %', pelRate('2024-03-15')!, 2.25);
  eq('PEL ouvert le 31/12/2022 → 1 %', pelRate('2022-12-31')!, 1);
  eq('PEL ouvert le 01/01/2026 → 2 %', pelRate('2026-01-01')!, 2);
  eq('PEL 2002 → 3,27 %', pelRate('2002-05-02')!, 3.27);
  eq('PEL 2010 : pas de fermeture auto', pelEnd('2010-05-02'), undefined);
  eq('PEL 2024 fermé en 2039', pelEnd('2024-03-15'), '2039-03-15');
  eq('Spirit 2 Yomoni : pilotée 0,7', feesOf('linxea-spirit-2', 'yomoni').pilotPct, 0.7);
  eq('Spirit 2 : ETF 1 000 € → 0,60 €', contractTradeFee({ id: 'e', name: 'AV', kind: 'Assurance Vie', cash: 0, contract: { presetId: 'linxea-spirit-2', mode: 'libre', fees: feesOf('linxea-spirit-2', 'libre') } }, 1000, 'ETF'), 0.6);
  eq('Spirit 2 : fonds → 0 €', contractTradeFee({ id: 'e', name: 'AV', kind: 'Assurance Vie', cash: 0, contract: { presetId: 'linxea-spirit-2', mode: 'libre', fees: feesOf('linxea-spirit-2', 'libre') } }, 1000, 'Fonds'), 0);
  eq('secteur Yahoo', sectorFromYahoo('Consumer Cyclical'), 'Conso. cyclique');
  eq('pays ISIN NL', countryFromIsin('NL0012866412'), 'Pays-Bas');
  eq('ISIN invalide', countryFromIsin('NL00'), undefined);
  eq('ligne reprise : pas de mouvement de cash', orderCashDelta({ id: 'i', date: '2026-01-01', side: 'buy', ticker: 'X', name: 'X', qty: 3, price: 100, envelopeId: 'e', fees: 0, ttf: 0, initial: true }), 0);
}

// justETF : extrait réel de la page de l'ETF IE00BH4G7D40 (10/12/2026)
{
  const j = parseJustEtf(readFileSync('tests/logic/fixtures/justetf_36ba.html', 'utf8'))!;
  eq('justETF : 5 lignes de pays', Object.keys(j.countries).length, 5);
  eq('justETF : États-Unis 79,73', j.countries['États-Unis'], 79.73);
  eq('justETF : secteurs Soins de santé 10,44', j.sectors['Soins de santé'], 10.44);
  eq('justETF : page sans tableau → rien', parseJustEtf('<html>rien</html>'), null);
  const c = mapWeights(j.countries, 'countries'), sct = mapWeights(j.sectors, 'sectors');
  eq('noms : Grande-Bretagne → Royaume-Uni', c['Royaume-Uni'], 4.55);
  eq('noms : Autre → pays non détaillés', c[OTHER_COUNTRIES], 10.48);
  eq('noms : Soins de santé → Santé', sct['Santé'], 10.44);
  eq('noms : Télécommunication → Communication', sct['Communication'], 5.84);
  eq('noms : Autre → Autres secteurs', sct['Autres secteurs'], 27.19);
  eq('noms : biens de consommation cycliques', sectorName('biens de consommation cycliques'), 'Conso. cyclique');
  eq('noms : Korea (South)', countryName('Korea (South)'), 'Corée du Sud');
  eq('noms : inconnu gardé tel quel', countryName('Atlantide'), 'Atlantide');
}
// Cours introuvable sur Yahoo par ISIN : cotations en euros lues sur justETF (IE00BHZPJ908, 10/12/2026)
{
  const syms = yahooSymbolsFromListings(readFileSync('tests/logic/fixtures/justetf_edmu_cotations.html', 'utf8'));
  eq('cotations : Xetra puis Milan, en euros seulement', syms.join(','), 'EDMU.DE,EDME.MI');
  eq('cotations : page sans tableau', yahooSymbolsFromListings('<html></html>').length, 0);
}
// Or et matières premières : à part, mais pas les fonds de sociétés minières
{
  eq('ETC argent', assetClass(undefined, 'iShares Physical Silver ETC'), 'Matières premières');
  eq('ETC or', assetClass(undefined, 'Amundi Physical Gold ETC'), 'Or');
  eq('Gold Miners = actions', assetClass(undefined, 'VanEck Gold Miners UCITS ETF'), 'Actions');
  eq('Commodity producers = actions', assetClass(undefined, 'iShares MSCI World Commodity Producers'), 'Actions');
  eq('matières premières larges', assetClass(undefined, 'Amundi Bloomberg Equal-weight Commodity ex-Agriculture'), 'Matières premières');
  eq('pétrole brut', assetClass(undefined, 'WisdomTree WTI Crude Oil'), 'Matières premières');
  eq('Oil & Gas = actions', assetClass(undefined, 'iShares Oil & Gas Exploration & Production'), 'Actions');
  eq('or : pas de lecture justETF', needsFetch({ id: 'g', ticker: 'GLD', name: 'Amundi Physical Gold ETC', isin: 'FR0013416716', sectors: [], type: 'ETF', qty: 1, pru: 1, price: 1, dividend: 0 }), false);
  eq('MSCI World : pas une matière première', isCommodity(undefined, 'Amundi MSCI World'), false);
}
// Objets de valeur
{
  const st = defaultYearState(2026);
  const v1 = { id: 'v1', name: 'Cartes Pokémon', category: 'Collection' as const, purchaseDate: '2024-03', purchasePrice: 320, estimates: [{ date: '2026-11-15', value: 540 }] };
  const v2 = { id: 'v2', name: 'Pièces d’or', category: 'Or / métal physique' as const, purchasePrice: 0, estimates: [{ date: '2026-01-10', value: 1000 }] };
  const w = { ...st, valuables: [v1, v2] };
  const t = valuablesTotals(w);
  eq('objets : valeur totale', t.value, 1540);
  eq('objets : payé (prix inconnu = 0)', t.paid, 320);
  eq('objets : plus-value sur les prix connus seulement', t.gain, 220);
  eq('objets : plus-value en %', t.gainPct!, 68.75);
  eq('objets : dans le patrimoine net', wealthTotals(w, 2026).netWorth - wealthTotals(st, 2026).netWorth, 1540);
  eq('objets : estimation de 11 mois = à mettre à jour', isStale(v2, new Date('2026-12-10T12:00:00')), true);
  eq('objets : estimation récente', isStale(v1, new Date('2026-12-10T12:00:00')), false);
  const v3 = withEstimate(v1, '2026-12-10', 600);
  eq('objets : nouvelle estimation = valeur actuelle', currentValue(v3), 600);
  eq('objets : historique gardé', v3.estimates.length, 2);
  eq('objets : même jour remplacé', withEstimate(v3, '2026-12-10', 610).estimates.length, 2);
  const a = currentAllocation(w, 'type').items;
  eq('répartition : or physique avec l’or', a.get('Or'), 1000);
  eq('répartition : objets de valeur', a.get('Objets de valeur'), 540);
}
// Tableau collé à la main
{
  const a = parsePasted('Pays\nFrance 41,2 %\nAllemagne\t18.5%\nItalie\n12\nAutres 28,3 %', 'countries');
  eq('collé : 4 lignes', a.rows.length, 4);
  eq('collé : nom et % sur deux lignes', a.rows.find((r) => r.name === 'Italie')?.pct, 12);
  eq('collé : total', a.total, 100);
  eq('collé : Autres → pays non détaillés', a.rows.some((r) => r.name === OTHER_COUNTRIES), true);
  const b = parsePasted('United States 83.66\nUnited Kingdom 4.84\nOther 1.13\nCash and/or Derivatives 0.25', 'countries');
  eq('collé anglais : États-Unis', b.rows.find((r) => r.name === 'États-Unis')?.pct, 83.66);
  eq('collé : Other + liquidités regroupés', b.rows.find((r) => r.name === OTHER_COUNTRIES)?.pct, 1.38);
  eq('collé : rien de lisible', parsePasted('bonjour\nau revoir', 'sectors').rows.length, 0);
}
// Ordre des sources : collé > fiche > justETF
{
  const base = { id: 'x', ticker: 'XX', sectors: [], type: 'ETF' as const, qty: 1, pru: 1, price: 1, dividend: 0 };
  const fetched = { fetchedAt: '2026-12-10', countries: { 'États-Unis': 80, [OTHER_COUNTRIES]: 20 }, sectors: { Finance: 100 } };
  const unknownFund = { ...base, name: 'Fonds Z', isin: 'IE00BQZJBM26', fetched };
  eq('justETF utilisé sans fiche', exposureOf(unknownFund).countries['États-Unis'], 80);
  eq('source justETF', fundSource(unknownFund), 'justetf');
  const withPreset = { ...base, name: 'iShares $ Corp', isin: 'IE00BH4G7D40', fetched };
  eq('la fiche passe avant justETF', exposureOf(withPreset).countries['États-Unis'], 83.66);
  eq('fonds avec fiche : pas de lecture justETF', needsFetch(withPreset), false);
  const pasted = { ...withPreset, exposure: { sectors: { Finance: 100 }, countries: { Japon: 100 }, source: 'Collé à la main' } };
  eq('le collé passe avant la fiche', exposureOf(pasted).countries['Japon'], 100);
  eq('fonds sans données : à lire', needsFetch({ ...base, name: 'Fonds Y', isin: 'IE00BQZJBM26' }), true);
  eq('lu il y a 10 jours : pas relu', needsFetch(unknownFund), false);
  eq('lu il y a 4 mois : relu', needsFetch({ ...unknownFund, fetched: { ...fetched, fetchedAt: '2026-08-01' } }), true);
  eq('action : jamais lue sur justETF', needsFetch({ ...base, type: 'Action' as const, name: 'Total', isin: 'FR0000120271' }), false);
  for (const id of ['ishares-europe-ctb', 'ishares-em-ctb', 'ishares-usd-corp-sri', 'ishares-eur-corp-sri']) {
    const pr = INDEX_PRESETS.find((x) => x.id === id)!;
    eq(`fiche ${id} : pays à 100 %`, Object.values(pr.countries).reduce((t, v) => t + v, 0), 100, 0.02);
  }
}
// Tri des tableaux
{
  const l = [{ n: 'étoile', v: 3 }, { n: 'Abricot', v: null }, { n: 'zèbre', v: 10 }, { n: 'Coffret 10', v: 2 }, { n: 'Coffret 9', v: 1 }];
  const get = (x: typeof l[number], k: 'n' | 'v') => x[k];
  eq('tri : noms A→Z (accents, majuscules, nombres)', sortBy(l, { key: 'n', dir: 'asc' }, get).map((x) => x.n).join(','), 'Abricot,Coffret 9,Coffret 10,étoile,zèbre');
  eq('tri : noms Z→A', sortBy(l, { key: 'n', dir: 'desc' }, get)[0].n, 'zèbre');
  eq('tri : valeurs décroissantes, vides à la fin', sortBy(l, { key: 'v', dir: 'desc' }, get).map((x) => x.v ?? '-').join(','), '10,3,2,1,-');
  eq('tri : valeurs croissantes, vides à la fin', sortBy(l, { key: 'v', dir: 'asc' }, get).map((x) => x.v ?? '-').join(','), '1,2,3,10,-');
  eq('tri : aucun = ordre d’origine', sortBy(l, null, get).map((x) => x.n).join(','), l.map((x) => x.n).join(','));
}
// Économisé dans l'année : versements, sans solde de départ ni intérêts
{
  const st = {
    savingsDeposits: [
      { id: 'a', accountId: 'l', date: '2026-02-01', amount: 2000, inBalance: true },
      { id: 'b', accountId: 'l', date: '2026-05-01', amount: 3000 },
      { id: 'c', accountId: 'l', date: '2026-06-01', amount: -500 },
      { id: 'd', accountId: 'l', date: '2026-12-31', amount: 120, interest: true },
      { id: 'e', accountId: 'l', date: '2025-05-01', amount: 9000 },
    ],
    brokerOrders: [
      { id: 'o1', date: '2026-03-01', side: 'buy', ticker: 'DEPOT', name: 'Apport', qty: 1, price: 1000, envelopeId: 'p', fees: 0 },
      { id: 'o2', date: '2026-04-01', side: 'sell', ticker: 'DEPOT', name: 'Retrait', qty: 1, price: 200, envelopeId: 'p', fees: 0 },
      { id: 'o3', date: '2026-04-01', side: 'buy', ticker: 'CW8.PA', name: 'MSCI', qty: 2, price: 500, envelopeId: 'p', fees: 0, initial: true },
    ],
  } as unknown as Parameters<typeof savedInYear>[0];
  const r = savedInYear(st, 2026);
  eq('économisé : livrets (versés, déjà compris inclus, sans intérêts ni autre année)', r.savings, 4500);
  eq('économisé : placements (apport − retrait, sans ligne déjà détenue)', r.invest, 800);
  eq('économisé : total', r.total, 5300);
}
// Récap du jour
{
  // Séances (heure de Paris) : lun 14/12, mar 15/12, mer 16/12 (en cours, cours à 15 h)
  const ts = [Date.UTC(2026, 11, 14, 8) / 1000, Date.UTC(2026, 11, 15, 8) / 1000, Date.UTC(2026, 11, 16, 8) / 1000];
  const meta = { regularMarketTime: Date.UTC(2026, 11, 16, 14) / 1000, chartPreviousClose: 90, exchangeTimezoneName: 'Europe/Paris' };
  eq('veille : clôture de mardi (pas celle d’avant les 5 jours)', previousDayClose(meta, ts, [100, 102, 101]), 102);
  eq('veille : marché fermé (cours = séance de mardi) → lundi', previousDayClose({ ...meta, regularMarketTime: Date.UTC(2026, 11, 15, 16, 30) / 1000 }, ts.slice(0, 2), [100, 102]), 100);
  eq('veille sans clôture chez Yahoo → repli sur les cours horaires', previousDayMissing(meta, ts, [100, null, 101]), true);
  eq('veille complète → pas de repli', previousDayMissing(meta, ts, [100, 102, 101]), false);
  eq('jour férié (pas de barre) → pas de repli', previousDayMissing(meta, [ts[0], ts[2]], [100, 101]), false);
  eq('contrat à terme : variation donnée par Yahoo', futuresChange('NG=F', { regularMarketChangePercent: -11.8 }), -11.8);
  eq('action : calcul de l’appli gardé', futuresChange('AAPL', { regularMarketChangePercent: -11.8 }), null);
  eq('contrats : ce mois et les suivants', nextContracts('NG=F', new Date('2026-12-28T12:00:00Z')).slice(0, 3).join(' '), 'NGZ26.NYM NGF27.NYM NGG27.NYM');
  eq('contrats voisins pas confondus', sameContract({ price: 1370.2, pct: -0.947 }, { price: 1372.4, pct: -0.435 }), false);
  eq('veille : previousClose donné par Yahoo prioritaire', previousDayClose({ ...meta, previousClose: 99 }, ts, [100, 102, 101]), 99);
  eq('tag : suit le marché', tagOf(-0.6, -0.5), 'suit');
  eq('tag : moins bien', tagOf(-3.1, -0.4), 'moins');
  eq('tag : mieux', tagOf(0.9, -0.3), 'mieux');
  eq('tag : grosse journée, écart relatif', tagOf(-4.5, -4), 'suit');
  eq('marché : action française → CAC 40', benchFor({ type: 'Action', country: 'France' } as never, 'Veolia'), 'cac');
  eq('marché : or → or', benchFor({ type: 'ETF', name: 'Amundi Physical Gold' } as never, 'Amundi Physical Gold'), 'gold');
  const positions = [
    { ticker: 'SGO', name: 'Saint-Gobain', envelopeId: 'p', qty: 10, value: 1200, avgCost: 0, price: 120, cost: 0, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null },
    { ticker: 'CW8', name: 'MSCI World', envelopeId: 'p', qty: 5, value: 3000, avgCost: 0, price: 600, cost: 0, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null },
    { ticker: 'INS', name: 'Assurance', envelopeId: 'p', qty: 5, value: 1000, avgCost: 0, price: 200, cost: 0, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null },
  ] as never[];
  const holdings = [{ ticker: 'SGO', envelopeId: 'p', type: 'Action', country: 'France' }, { ticker: 'CW8', envelopeId: 'p', type: 'ETF', exposure: { sectors: {}, countries: { 'États-Unis': 70, Japon: 30 } } }, { ticker: 'INS', envelopeId: 'p', type: 'ETF', exposure: { sectors: {}, countries: { Allemagne: 40, France: 30, Suisse: 30 } } }] as never[];
  const daily = new Map([['p|SGO', { pct: -3, time: null, symbol: 'SGO.PA' }], ['p|CW8', { pct: -0.6, time: null, symbol: 'CW8.PA' }], ['p|INS', { pct: 1, time: '2026-12-16T16:35:00Z', symbol: 'INS.DE' }]]);
  const idx = [{ id: 'cac', label: 'CAC 40', changePercent: -0.4, price: 7000, marketTime: null }, { id: 'sp', label: 'S&P 500', changePercent: -0.9, price: 6000, marketTime: null }, { id: 'stoxx', label: 'Stoxx 600', changePercent: -0.3, price: 500, marketTime: null }, { id: 'world', label: 'Monde (MSCI World)', changePercent: -0.7, price: 150, marketTime: null }];
  const r = buildRecap(positions, holdings, daily, idx);
  eq('récap : plus gros mouvement en premier', r.lines[0].name, 'Saint-Gobain');
  eq('récap : gain du jour en euros (1200 → −37,11 €)', Math.round(r.lines[0].dayEur * 100) / 100, -37.11);
  eq('récap : comparé au CAC 40, moins bien', `${r.lines[0].bench?.id} ${r.lines[0].tag}`, 'cac moins');
  eq('récap : ETF USA comparé au S&P 500', r.lines.find((l) => l.name === 'MSCI World')?.bench?.id, 'sp');
  eq('récap : ETF Europe comparé au Stoxx 600, mieux', `${r.lines.find((l) => l.name === 'Assurance')?.bench?.id} ${r.lines.find((l) => l.name === 'Assurance')?.tag}`, 'stoxx mieux');
  eq('récap : part de la baisse', /\(\d+\u00a0% de ta baisse\)/.test(r.lines[0].weight), true);
  eq('récap : ligne qui amortit', r.lines.find((l) => l.name === 'Assurance')?.weight.includes('amorti'), true);
  eq('récap : séance = heure la plus récente', r.session, '2026-12-16T16:35:00Z');
  eq('ambiance : VIX 22 nerveuse', moodOf(22)?.label, 'nerveuse');
  eq('ambiance : VIX 13 calme', moodOf(13)?.label, 'calme');
  eq('ambiance : pas de VIX', moodOf(null), null);
}
// Synthèse du jour sans IA (titres fictifs)
{
  eq('nouvelle : rachat', kindOf('Le groupe X va racheter une participation de 15 % dans Y'), 'rachat ou cession');
  eq('nouvelle : objectif abaissé', kindOf('Jefferies abaisse son objectif de cours sur X'), 'objectif de cours abaissé');
  eq('nouvelle : avertissement', kindOf('X lance un avertissement sur ses résultats annuels'), 'prévisions abaissées');
  eq('nouvelle : analyste dégrade', kindOf('HSBC dégrade X à conserver'), 'analyste plus prudent');
  eq('nouvelle : résultats', kindOf('X : chiffre d’affaires en hausse au troisième trimestre'), 'résultats');
  eq('nouvelle : rien', kindOf('Le CAC 40 termine en baisse'), null);
  const now = '2026-12-16T15:00:00Z';
  const news = [
    { title: 'X négocie le rachat de 15 % de Y', publisher: 'Zonebourse', link: 'https://a', time: '2026-12-16T10:40:00Z' },
    { title: 'X recule sous un support technique', publisher: 'ABC Bourse', link: 'https://b', time: '2026-12-16T09:00:00Z' },
    { title: 'X : accord en vue pour une participation dans Y', publisher: 'Boursorama', link: 'https://c', time: '2026-12-16T08:00:00Z' },
    { title: 'X rachète un fournisseur italien', publisher: 'Vieux journal', link: 'https://d', time: '2026-12-01T08:00:00Z' },
  ];
  const d = newsOfDay(news, '2026-12-15T15:00:00Z');
  eq('jour : article trop vieux écarté', d.list.length, 3);
  eq('jour : type le plus fréquent', `${d.kind} ${d.count}`, 'rachat ou cession 2');
  eq('jour : article principal = le plus récent de ce type', d.main?.publisher, 'Zonebourse');
  const line = { key: 'p|X', name: 'X', value: 600, pct: -4.3, dayEur: -27, symbol: 'X.PA', bench: { id: 'cac', label: 'CAC 40', pct: -0.8 }, tag: 'moins' as const, why: '', fund: false, weight: '' };
  const ex = explainLine(line, news, '2026-12-15T15:00:00Z');
  eq('synthèse : article principal et son type', `${ex.kind} | ${ex.main?.publisher} | ${ex.more}`, 'rachat ou cession | Zonebourse | 2');
  eq('synthèse : une phrase factuelle', ex.text, 'Recule de 4,3\u00a0% (le CAC 40 −0,8\u00a0%) le jour où la presse parle d’un rachat ou d’une cession (Zonebourse, Boursorama).');
  eq('synthèse : sans article, phrase courte', explainLine(line, [], '2026-12-15T15:00:00Z').text, 'Pas d’article du jour : baisse plus que le marché (le CAC 40 −0,8\u00a0%).');
  eq('nom court', cleanName('EssilorLuxottica Société anonyme') + ' / ' + cleanName('Compagnie de Saint-Gobain S.A.'), 'EssilorLuxottica / Saint-Gobain');
  eq('source : site non financier écarté', isFinanceSource('avenuemontaigneparis.com'), false);
  eq('source : Zonebourse gardé', isFinanceSource('Zonebourse'), true);
  const xml = `<rss><channel><item><title>X négocie le rachat de Y - Zonebourse</title><link>https://news.google.com/rss/articles/abc</link><pubDate>Wed, 16 Dec 2026 10:40:00 GMT</pubDate><source url="https://www.zonebourse.com">Zonebourse</source></item><item><title>Vieux &amp; oublié - Z</title><link>https://news.google.com/x</link><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate><source url="https://z">Z</source></item></channel></rss>`;
  const g = parseGoogleNews(xml, Date.parse(now));
  eq('flux Google : titre sans le journal, journal à part', `${g[0]?.title} | ${g[0]?.publisher}`, 'X négocie le rachat de Y | Zonebourse');
  eq('flux Google : vieux article écarté', g.length, 1);
  eq('nom cherché : Compagnie de Saint-Gobain S.A.', searchName('Compagnie de Saint-Gobain S.A.'), 'Saint-Gobain');
  eq('nom cherché : EssilorLuxottica Société anonyme', searchName('EssilorLuxottica Société anonyme'), 'EssilorLuxottica');
}
// Analyse des dividendes
{
  const today = new Date('2026-12-16T12:00:00');
  const divs = [2019, 2020, 2021, 2022, 2023, 2024, 2025].flatMap((y, i) => [{ date: `${y}-05-10`, amount: 1 + i * 0.1 }, { date: `${y}-11-10`, amount: 1 + i * 0.1 }]).concat([{ date: '2026-05-10', amount: 2 }]);
  const t = yearTotals(divs, today);
  eq('div : années complètes seulement', `${t.years[0].year}-${t.years[t.years.length - 1].year}`, '2019-2025');
  eq('div : total annuel (2 versements)', t.years[0].amount, 2);
  eq('div : année en cours à part', t.thisYear, 2);
  eq('div : régulier, pas de baisse', JSON.stringify(regularity(t.years)), JSON.stringify({ noCutYears: 6, cutYear: null }));
  eq('div : baisse repérée', regularity([{ year: 2022, amount: 2 }, { year: 2023, amount: 1.5 }, { year: 2024, amount: 1.6 }]).cutYear, 2023);
  eq('div : année sans versement = baisse', regularity(yearTotals([{ date: '2021-05-01', amount: 1 }, { date: '2023-05-01', amount: 1 }], today).years).cutYear, 2024);
  eq('div : croissance sur 5 ans', Math.round((growth(t.years) ?? 0) * 10) / 10, Math.round((Math.pow(3.2 / 2.2, 1 / 5) - 1) * 1000) / 10);
  eq('div : pas assez d’années', growth([{ year: 2024, amount: 1 }, { year: 2025, amount: 1 }]), null);
  const base = { years: t.years, noCutYears: 6, cutYear: null, growthPct: 7.8, price: 100, avgCost: 90 };
  eq('étiquettes : régulier + hausse + moyen', tagsFor({ ...base, yieldPct: 3, payoutRatio: null }).map((x) => x.tone).join(','), 'ok,ok,mid');
  eq('étiquettes : rendement très élevé', tagsFor({ ...base, yieldPct: 9, payoutRatio: null }).some((x) => x.tone === 'warn'), true);
  eq('étiquettes : plus que le bénéfice', tagsFor({ ...base, yieldPct: 3, payoutRatio: 120 }).some((x) => x.label === 'Verse plus que son bénéfice'), true);
  const line = { key: 'p|A', name: 'A', qty: 10, price: 100, perShare12: 4, netFactor: 1 } as never;
  const flat = projectDividends([line], { saving: 0, sharePct: 50, divGrowth: 0, priceGrowth: 0, years: 3, reinvest: false }, 2026);
  eq('projection div : sans versement ni hausse = stable', flat.final, 40);
  eq('projection div : cumul 3 ans', flat.cumulative, 120);
  const grow = projectDividends([line], { saving: 2000, sharePct: 50, divGrowth: 0, priceGrowth: 0, years: 1, reinvest: false }, 2026);
  eq('projection div : 1 000 € investis = 10 actions de plus', grow.perLine[0].qtyEnd, 20);
  eq('projection div : dividende sur 20 actions', grow.final, 80);
  const re = projectDividends([line], { saving: 0, sharePct: 0, divGrowth: 0, priceGrowth: 0, years: 2, reinvest: true }, 2026);
  eq('projection div : réinvesti → 2e année plus haute', re.rows[1]['p|A'] > re.rows[0]['p|A'], true);
  const ten = projectDividends([line], { saving: 1200, sharePct: 100, divGrowth: 0, priceGrowth: 0, years: 10, reinvest: false }, 2026);
  eq('projection div : 100 €/mois → 12 000 € versés en 10 ans', Math.round(ten.byYear[9].invested), 12000);
  eq('projection div : valeur des lignes = 1 000 € + 12 000 € (cours stable)', Math.round(ten.byYear[9].value), 13000);
  eq('projection div : dividendes reçus cumulés', Math.round(ten.byYear[9].cumulative), Math.round(ten.cumulative));
}
// Import d'un tableau d'objets (.xlsx fictif)
void (async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const buf = readFileSync(join(process.cwd(), 'tests/logic/fixtures/objets_exemple.xlsx'));
  const rows = await readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const res = parseValuablesTable(rows);
  if ('error' in res) { eq('import : tableau lu', res.error, ''); } else {
    eq('import : 2 lignes gardées (sans valeur et totaux ignorés)', res.lines.length, 2);
    const l = res.lines[0];
    eq('import : nom avec &', l.name, 'Coffret test A & B');
    eq('import : quantité', l.quantity, 2);
    eq('import : prix unitaire (pas le total)', l.price, 50);
    eq('import : ancienne valeur', l.oldValue!, 60);
    eq('import : valeur actuelle', l.value, 75.5);
    eq('import : note avec source', l.note, 'Source : Site exemple · fiabilité bonne');
    eq('import : non scellé noté', res.lines[1].note, 'Source : non trouvé · non scellé');
    const m = mergeImport([], res.lines, '2026-12-10', '2025-06-10');
    eq('import : ajoutés', m.added, 2);
    eq('import : deux estimations', m.list[0].estimates.length, 2);
    eq('import : valeur totale avec quantités', valuablesTotals({ valuables: m.list }).value, 291);
    eq('import : payé avec quantités', valuablesTotals({ valuables: m.list }).paid, 200);
    const again = mergeImport(m.list, res.lines, '2026-12-11', '2025-06-10');
    eq('import refait : pas de doublon', again.list.length, 2);
    eq('import refait : mis à jour', again.updated, 2);
    eq('import refait : nouvelle estimation ajoutée', again.list[0].estimates.length, 3);
  }
  const evo = parseValuablesTable([['Produit', 'Valeur actuelle'], ['ETB Évolutions Prismatiques', 120], ['Total', 120]]);
  eq('import : « Évolutions » n’est pas une ligne de total', 'lines' in evo ? evo.lines.length : -1, 1);
  eq('import : mauvais tableau', 'error' in parseValuablesTable([['a', 'b'], [1, 2]]), true);

{
  // Courbe jour par jour : 10 titres à 100 le 1er déc., +10 % le 2, achat de 10 à 110 le 3 (cours inchangé), +10 % le 4
  const o = (id: string, date: string, q: number, p: number, extra = {}) => ({ id, date, side: 'buy' as const, ticker: 'X.PA', name: 'X', qty: q, price: p, envelopeId: 'e', fees: 0, ttf: 0, ...extra });
  const c = new Map([['2026-11-30', 95], ['2026-12-01', 100], ['2026-12-02', 110], ['2026-12-03', 110], ['2026-12-04', 121]]);
  const r = dailyPerformance({ orders: [o('a', '2026-12-01', 10, 100), o('b', '2026-12-03', 10, 110)], closes: new Map([['X.PA', c]]) });
  eq('courbe : commence au 1er ordre', r.perf[0].date, '2026-12-01');
  eq('courbe : +10 % le 2', (r.perf[1].index - 1) * 100, 10);
  eq('courbe : un achat ne fait pas monter la courbe', (r.perf[2].index - 1) * 100, 10);
  eq('courbe : +21 % au total', (r.perf[3].index - 1) * 100, 21);
  eq('courbe : valeur finale 20 × 121', r.perf[3].value, 2420);
  eq('valeur à quantités actuelles : 20 × 95 au début de l’historique', r.atCurrentQty[0].value, 1900);
  eq('valeur à quantités actuelles : depuis le 30 nov.', r.valueFrom, '2026-11-30');
  // Vente totale : pas de saut aberrant
  const rs = dailyPerformance({ orders: [o('a', '2026-12-01', 10, 100), o('s', '2026-12-03', 10, 110, { side: 'sell' })], closes: new Map([['X.PA', c]]) });
  eq('courbe : vente totale sans saut', (rs.perf[2].index - 1) * 100, 10);
  eq('courbe : rien détenu → pas de valeur à quantités actuelles', rs.atCurrentQty.length, 0);
  // Ligne déjà détenue à PRU 50, cours 100 : pas de « gain » à l’entrée
  const ri = dailyPerformance({ orders: [o('i', '2026-12-01', 10, 50, { initial: true })], closes: new Map([['X.PA', c]]) });
  eq('courbe : ligne reprise à 0 % à l’entrée', (ri.perf[0].index - 1) * 100, 0);
  eq('période 6 mois', periodStart('2026-12-16', '6m'), '2026-06-16');
  eq('période depuis janvier', periodStart('2026-12-16', 'ytd'), '2026-01-01');
  eq('indice rebasé', rebase(['2026-12-01', '2026-12-04'], c)[1]!, 21);
}
// Taille de l'écran et dates des courbes
{
  eq('zoom : 21 pouces à 100 % (1908 × 989) → 1,2', uiZoomFor(1908, 989), 1.2);
  eq('zoom : 14 pouces à 150 % (1280 × 667) → 0,8', uiZoomFor(1280, 667), 0.8);
  eq('zoom : fenêtre de référence → 1', uiZoomFor(1440, 900), 1);
  eq('zoom : très grand écran plafonné à 1,4', uiZoomFor(3840, 2000), 1.4);
  eq('zoom − / + : un cran, puis bloqué au bout', JSON.stringify([nextZoom(100, 1), nextZoom(100, -1), nextZoom(130, 1), nextZoom(70, -1)]), JSON.stringify([110, 90, 130, 70]));
  eq('dates : historique de 2 semaines → jour et mois', axisDate('2026-12-09', '2026-12-23')('2026-12-15'), '15\u00a0déc.');
  eq('dates : 1 an → mois et année', axisDate('2025-12-23', '2026-12-23')('2026-07-01'), 'juil.\u00a026');
  const days = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10));
  const t = monthTicks(days)!;
  eq('graduations : un mois une seule fois, au plus 8', t.length <= 8 && new Set(t.map((d) => d.slice(0, 7))).size === t.length, true);
  eq('graduations : rien d’imposé sur 2 semaines', monthTicks(days.slice(0, 14)), undefined);
  eq('période : historique plus court que « 1 an » → vraie date', periodWords('sur 1 an', '2025-12-23', '2026-12-09'), `depuis le ${dayMonth('2026-12-09')}`);
  eq('période : historique assez long → « sur 1 an »', periodWords('sur 1 an', '2025-12-23', '2025-12-23'), 'sur 1 an');
}
  {
    const list = parseListed({ response: { docs: [
      { isin: 'FR0000125007', gnr_full_name: 'SAINT GOBAIN', gnr_short_name: 'SAINT GOBAIN/ACT', gnr_cfi_code: 'ESVUFN' },
      { isin: 'FR0004050250', gnr_full_name: 'NEURONES', gnr_short_name: 'NEURONES/EQ', gnr_cfi_code: 'ESVUFN' },
      { isin: 'FR0013380607', gnr_full_name: 'Amundi CAC 40 UCITS ETF Acc', gnr_short_name: 'AMUNDI/CAC', gnr_cfi_code: 'CEOGES' },
      { isin: 'pas un isin', gnr_full_name: 'X' }] } });
    eq('ISIN : registre lu, codes invalides écartés', list.length, 3);
    eq('ISIN : le nom le plus proche d’abord', closest('Compagnie de Saint-Gobain S.A.', false, list)[0]?.isin, 'FR0000125007');
    eq('ISIN : une action ne prend pas un ETF', closest('Amundi CAC 40', false, list).length, 0);
    eq('ISIN : seules les formes juridiques en commun → rien', closest('Compagnie Groupe SA', false, list).length, 0);
    const at = Date.now();
    eq('ISIN : non trouvé, pas recherché avant 30 jours', JSON.stringify([knownIsin({ X: { isin: null, at } }, 'X', at), knownIsin({ X: { isin: null, at } }, 'X', at + 31 * 864e5)]), JSON.stringify([null, undefined]));
    // Yahoo dates a month from its first day at midnight in Paris: 31 August 22:00 UTC is September.
    const q = (open: number[], high: number[], low: number[], close: number[]) => ({ quote: [{ open, high, low, close, volume: close.map(() => 10) }] });
    const mois = parseCandles({ chart: { result: [{ meta: { exchangeTimezoneName: 'Europe/Paris', currency: 'EUR' }, timestamp: ['2026-10-31T23:00Z', '2026-11-30T23:00Z', '2026-12-23T09:00Z'].map((d) => Date.parse(d) / 1000), indicators: q([10, 11, 12], [12, 13, 14], [9, 10, 8], [11, 12, 13]) }] } }, true).points;
    eq('mois de Yahoo : bonne date, cours du jour réuni à son mois', JSON.stringify(mois.map((p) => [p.date, p.open, p.high, p.low, p.close])), JSON.stringify([['2026-11-01', 10, 12, 9, 11], ['2026-12-01', 11, 14, 8, 13]]));
    eq('mois de Yahoo : heure d’été', parseCandles({ chart: { result: [{ meta: { exchangeTimezoneName: 'Europe/Paris' }, timestamp: [Date.parse('2002-08-31T22:00Z') / 1000], indicators: q([1], [1], [1], [1]) }] } }, true).points[0].date, '2002-09-01');
    const jours = Array.from({ length: 200 }, (_, i) => { const c = 50 + i * 0.2 + 6 * Math.abs(Math.sin(i / 12)); return { date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), open: c - 1, close: c, high: c + 1, low: c - 2, volume: 1 }; });
    const sem = toWeekly(jours);
    eq('semaine : ouverture du premier jour, clôture du dernier', JSON.stringify([sem[1].open, sem[1].close]), JSON.stringify([jours[4].open, jours[10].close]));
    const l = trendLines(jours).find((x) => x.kind === 'support')!;
    const v = jours.filter((p) => p.date >= l.from.date).map((p) => l.at(p.date));
    eq('support montant : une vraie droite', v.slice(2).every((y, i) => Math.abs(y - 2 * v[i + 1] + v[i]) < 1e-9), true);
    eq('support montant : passe par ses deux creux', JSON.stringify([l.at(l.from.date), l.at(l.to.date)].map((x) => +x.toFixed(6))), JSON.stringify([l.from.close, l.to.close].map((x) => +x.toFixed(6))));
  }
  // Un contrat à terme dont Yahoo ne donne pas la variation : aucune, pas un calcul sur la clôture d'un autre contrat.
  const real = globalThis.fetch, at = Date.UTC(2026, 11, 30, 11) / 1000;
  const reply = (more: object) => async () => new Response(JSON.stringify({ chart: { result: [{ meta: { symbol: 'NG=F', currency: 'EUR', regularMarketPrice: 2.73, chartPreviousClose: 3.543, regularMarketTime: at, exchangeTimezoneName: 'America/New_York', ...more }, timestamp: [at], indicators: { quote: [{ close: [2.73] }] } }] } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = reply({}) as typeof fetch; eq('gaz sans variation de Yahoo : rien, pas −22,9 %', (await fetchChartQuote('NG=F')).changePercent, null);
  globalThis.fetch = reply({ regularMarketChangePercent: -1.16 }) as typeof fetch; eq('gaz : la variation de Yahoo', (await fetchChartQuote('NG=F')).changePercent, -1.16);
  globalThis.fetch = real;
  console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
})();
