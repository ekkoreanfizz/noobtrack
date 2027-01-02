import { computeBilan } from '@/bilan';
import { computeDons, computeIncomeTax, householdParts } from '@/tax';
import { defaultTaxParams, defaultYearState } from '@/defaults';
import { embeddedRates, paramsForIncomeOf } from '@/rates';
import { placementTax } from '@/placementTax';
import type { AppState } from '@/types';
import type { NetWorthSnapshot } from '@/localSnapshots';

// 1.9.5 : quotient familial, dons, barème voté, impôt des placements, bilan. Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.5) => { const pass = typeof want === 'number' ? typeof got === 'number' && Math.abs(got - want) <= tol : got === want; if (pass) ok++; else { ko++; console.log('KO', n, '→', got, 'attendu', want); } };
const P = defaultTaxParams();
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

eq('parts : couple, 3 enfants', householdParts(true, 3), 4);
eq('parts : parent isolé, 1 enfant', householdParts(false, 1, true), 2);
eq('parts : seul sans enfant, case T ignorée', householdParts(false, 0, true), 1);

// Couple, 2 enfants, 120 000 € : 108 000 € après abattement ; à 2 parts 13 214 € environ, l'avantage des enfants est limité à 2 × 1 807 €.
const alone = computeIncomeTax(120000, P, 'salarie', 2, 0, { couple: true });
const kids = computeIncomeTax(120000, P, 'salarie', 3, 0, { couple: true });
eq('à 2 parts', alone.impotBrut, 2 * (17979 * 0.11 + (54000 - 29579) * 0.3));
eq('avantage des enfants plafonné', alone.impotBrut - kids.impotBrut, 3614);
eq('plafonné : vraie tranche', kids.tmi, 30);
eq('petit revenu : pas de plafond', computeIncomeTax(45000, P, 'salarie', 3, 0, { couple: true }).qfCapped, false);
const solo = computeIncomeTax(90000, P, 'salarie', 2.5, 0, { couple: false, soloParent: true });
eq('parent isolé, 2 enfants : 6 069 € au plus (exemple service-public)', computeIncomeTax(90000, P, 'salarie', 1, 0, { couple: false }).impotBrut - solo.impotBrut, 6069);
eq('parent isolé à 2 parts : décote d’une personne seule', computeIncomeTax(34000, P, 'salarie', 2, 0, { couple: false, soloParent: true }).decote, Math.min(2 * (15300 - 11600) * 0.11, 897 - 0.4525 * 2 * (15300 - 11600) * 0.11));

// Exemples chiffrés de service-public.gouv.fr (fiche F34328, revenus 2025) : revenu déjà après abattement.
for (const [n, r, parts, couple, soloParent, want] of [['couple, 1 enfant, 60 000', 60000, 2.5, true, false, 3410], ['couple, 1 enfant, 90 000', 90000, 2.5, true, false, 11400.98], ['couple, 2 enfants, 90 000', 90000, 3, true, false, 9593.98],
  ['parent isolé, 1 enfant', 30000, 2, false, true, 748], ['parent isolé, 2 enfants', 30000, 2.5, false, true, 110]] as [string, number, number, boolean, boolean, number][]) {
  eq(`service-public : ${n}`, computeIncomeTax(r, P, 'reel_controlee', parts, 0, { couple, soloParent }).impotBrut, want, 0.05);
}
eq('service-public : dons de 2 200 €', computeDons(2200, 0, 60000, P).reduction75, 1632, 0.01);

const V = paramsForIncomeOf(P, 2026);
eq('revenus 2026 : barème voté', V.voted, true);
eq('45 000 € avec le barème voté', computeIncomeTax(45000, V.params, 'salarie', 1).impotFinal, (30230 - 11855) * 0.11 + (40500 - 30230) * 0.3);
eq('barème corrigé à la main : gardé', paramsForIncomeOf({ ...P, brackets: P.brackets.map((b, i) => (i === 1 ? { ...b, limit: 12000 } : b)) }, 2026).voted, false);
eq('revenus 2027 : dernier barème connu, celui de 2027', paramsForIncomeOf(P, 2027).params.brackets.map((b) => b.limit).join(), '0,11855,30230,86438,185919');
eq('revenus 2025 : pas ce barème', paramsForIncomeOf(P, 2025).voted, false);

const g = computeDons(3000, 0, 40000, P);
eq('dons : 2 000 € à 75 %, le reste à 66 %', g.reduction75, 1500 + 660);
eq('dons : limite de 20 %', computeDons(0, 10000, 40000, P).reduction66, 8000 * 0.66);
eq('dons : excédent reporté', computeDons(0, 10000, 40000, P).carried, 2000);

const S = defaultYearState() as AppState;
const order = (o: object) => ({ id: Math.random().toString(), date: '2026-02-01', side: 'buy', name: 'X', qty: 10, price: 100, fees: 0, ttf: 0, ...o });
const st = { ...S, dividends: [], holdings: [{ id: 'h', ticker: 'A', envelopeId: 'pea', price: 150 }, { id: 'i', ticker: 'B', envelopeId: 'cto', price: 80 }],
  brokerEnvelopes: [{ id: 'pea', name: 'PEA', kind: 'PEA', cash: 0, openedOn: '2024-03-01' }, { id: 'cto', name: 'CTO', kind: 'CTO', cash: 0 }],
  brokerOrders: [order({ ticker: 'A', envelopeId: 'pea' }), order({ ticker: 'B', envelopeId: 'cto' }), order({ ticker: 'C', envelopeId: 'cto' }), order({ ticker: 'C', envelopeId: 'cto', side: 'sell', price: 130, date: '2026-05-01' })] } as unknown as AppState;
const pt = placementTax(st, embeddedRates, false, day(2026, 12, 23));
eq('PEA de moins de 5 ans : 31,4 %', pt.rows[0].tax, 157, 0.01);
eq('PEA : date des 5 ans', pt.rows[0].betterOn, '2029-03-01');
eq('PEA de plus de 5 ans : 18,6 %', placementTax(st, embeddedRates, false, day(2029, 3, 2)).rows[0].tax, 93, 0.01);
eq('CTO en perte : rien à payer', pt.rows[1].tax, 0);
eq('CTO : ventes de l’année', pt.sales?.tax, 300 * 0.314, 0.01);
eq('CTO : perte en attente', pt.latentLoss, -200);

// Bilan
const snap = (date: string, o: Partial<NetWorthSnapshot>): NetWorthSnapshot => { const s = { date, savings: 0, investments: 0, employeeSavings: 0, realEstate: 0, valuables: 0, total: 0, ...o }; return { ...s, total: s.savings + s.investments + s.employeeSavings + s.realEstate + (s.valuables ?? 0) }; };
const B = { ...S, brokerOrders: [], realEstateAssets: [], dividends: [], budgetMonths: {}, incomeSources: [{ id: 'i', name: 'Salaire', amount: 2000 }], budgetExpenses: [{ id: 'e', name: 'Courses', category: 'Courses', kind: 'courante', amount: 500 }],
  savingsDeposits: [{ id: 'd', accountId: 'la', amount: 300, date: '2026-12-15' }, { id: 'j', accountId: 'la', amount: 40, date: '2026-12-20', interest: true }],
  realOps: [{ id: 'o', date: '2026-11-10', amount: -700, category: 'Courses', label: 'x' }] } as unknown as AppState;
const y = computeBilan(B, [snap('2026-12-09', { savings: 1000, employeeSavings: 500, valuables: 100 }), snap('2026-12-22', { savings: 1340, employeeSavings: 650, valuables: 80 })], 2026, null, day(2026, 12, 23));
eq('année : taux d’épargne sur les mois suivis seulement', y.savingRate, 0.15, 1e-6);
eq('année : suivi depuis décembre', y.savedFrom, '2026-12-01');
eq('année : un relevé et onze mois prévus', y.spent, 700 + 11 * 500);
eq('année : relevés comptés', `${y.statementMonths}/${y.budgetMonths}`, '1/12');
const back = computeBilan({ ...B, realOps: [...B.realOps!, { id: 'r', date: '2026-11-20', amount: 200, category: 'Courses', label: 'remboursement' }] } as unknown as AppState, [], 2026, 10, day(2026, 12, 23));
eq('mois : un remboursement vient en moins', [back.spent, back.topSpend[0][1]].join(), '500,500');
eq('mois : les catégories du PDF font bien le total dépensé', y.spend.reduce((t, [, v]) => t + v, 0), y.spent);
const usd = { ...B, brokerEnvelopes: [{ id: 'us', name: 'CTO', kind: 'CTO', cash: 0, currency: 'USD', fxRate: 1.25 }, { id: 'eu', name: 'PEA', kind: 'PEA', cash: 0 }], dividends: [{ id: '1', envelopeId: 'us', ticker: 'KO', amount: 125, date: '2026-12-15' }, { id: '2', envelopeId: 'eu', ticker: 'AI.PA', amount: 10, date: '2026-12-15' }] } as unknown as AppState;
eq('dividende en dollars : compté en euros', computeBilan(usd, [], 2026, 11, day(2026, 12, 23)).dividends, 110);
const val = (l: string) => y.parts.find((p) => p.label === l)?.value;
eq('écart : intérêts', val('Intérêts des livrets'), 40);
eq('écart : épargne salariale', val('Épargne salariale'), 150);
eq('écart : objets de valeur', val('Objets de valeur'), -20);
eq('écart : rien d’inexpliqué', val('Saisies et corrections dans l’appli'), undefined);
eq('écart : la somme fait le total', y.parts.reduce((s, p) => s + p.value, 0), y.change!);
console.log(`1.9.5 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
