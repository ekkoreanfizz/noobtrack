/** 1.9.18 : crédits, réserve de sécurité, jours fermés, brief, rendement annuel. */
import type { AppState, ConsumerLoan } from '@/types';
import { defaultYearState } from '@/defaults';
import { lastPayment, loansOf } from '@/loans';
import { syncCredits } from '@/realEstate';
import { wealthTotals } from '@/wealth';
import { loanExpenses } from '@/budgetPlan';
import { monthsText, reserveOf } from '@/reserve';
import { closedFor, easter, nextClosed } from '@/marketDays';
import { briefRows, buildBrief, versus } from '@/brief';
import { dividendsOf, rateOfReturn } from '@/returnRate';
import { dailyPerformance } from '@/dailyPerformance';
import { assumptions, project, realRate, retirementAccounts, retirementOf, savedParts, savingsSplit, withRate } from '@/retirement';
import { lengthText, prepayOf } from '@/prepay';
import { loansOf as loansIn } from '@/loans';
import { project as projection, projectSplit } from '@/components/Projection';
import { estateOf, insuredTax, scaleTax, HEIRS } from '@/estate';
import { cleanPlan, messagesOf } from '../../server/evening';
import { frNumber, zoneDay } from '../../server/zoneDay';
import { readyMonth } from '@/automations';

let ok = 0, ko = 0;
const eq = (label: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log(`OK  ${label}`); } else { ko++; console.log(`KO  ${label}\n    attendu ${JSON.stringify(want)}\n    obtenu  ${JSON.stringify(got)}`); } };

const today = new Date(2026, 11, 24);
const loan: ConsumerLoan = { id: 'a', name: 'Crédit auto', kind: 'Auto', loanInitialCapital: 0, loanRate: 4.9, loanDurationMonths: 0, loanMonthlyPayment: 245, loanMonthlyInsurance: 0, remainingCredit: 9200, creditCheckpoint: { date: '2026-12-01', value: 9200 } };
const base: AppState = { ...defaultYearState(2026), loans: [loan], savingsAccounts: [{ id: 's', name: 'Livret A', rate: 1.7, ceiling: 22950, balance: 12000, isPreset: true }],
  budgetExpenses: [{ id: 'e', name: 'Loyer', category: 'Logement', kind: 'fixe', amount: 755 }], budgetSavings: [], incomeSources: [], budgetMonths: {} } as AppState;

eq('crédit : fin comptée depuis le reste à payer', lastPayment(loan, today), '2030-05');
eq('crédit : un mois plus tard', Math.round(loansOf(syncCredits(base, new Date(2027, 0, 5)), new Date(2027, 0, 5)).running[0].due * 100), Math.round((9200 - (245 - 9200 * 0.049 / 12)) * 100));
eq('crédit : mensualité trop faible → pas de date', lastPayment({ ...loan, loanMonthlyPayment: 30 }, today), undefined);
eq('crédit : retiré du patrimoine', wealthTotals(base).netWorth, 2800);
eq('crédit : dans le budget, sans « Crédit Crédit »', loanExpenses(base).map((e) => `${e.name} ${e.amount}`), ['Crédit auto 245']);
const r = reserveOf(base, 11)!;
eq('réserve : mois couverts et surplus', [r.months, r.goal, r.beyond], [12, 6, 6000]);
eq('réserve : arrondie vers le bas, un jour manquant pardonné', [monthsText(8.39), monthsText(5.99), monthsText(1.7), monthsText(0.4)], ['8 mois', '6 mois', '1,5 mois', '0 mois']);
eq('réserve : rien sans dépense', reserveOf({ ...base, loans: [], budgetExpenses: [] }, 11), null);
eq('Pâques', [2026, 2027, 2028].map(easter), ['2026-04-05', '2027-03-28', '2028-04-16']);
eq('bourse fermée (calendrier Euronext)', ['2026-12-25', '2027-03-26', '2027-03-29', '2027-05-01', '2026-12-24'].map(closedFor), ['Noël', 'Vendredi saint', 'Lundi de Pâques', null, null]);
eq('prochain jour fermé', nextClosed('2026-12-24', 3)?.date, '2026-12-25');
const pos = [{ ticker: 'A', envelopeId: 'p', name: 'Alpha SA', value: 1010, qty: 1 }, { ticker: 'B', envelopeId: 'p', name: 'Beta', value: 980, qty: 1 }] as never;
const t = '2026-12-23T16:35:00Z';
const daily = new Map([['p|A', { pct: 1, time: t, symbol: 'A' }], ['p|B', { pct: -2, time: t, symbol: 'B' }]]);
const idx = [{ id: 'world', label: '', changePercent: 0.7, price: 1, marketTime: '2026-12-22T21:00:00Z' }, { id: 'stoxx', label: '', changePercent: -0.4, price: 1, marketTime: t }, { id: 'vix', label: '', changePercent: 0, price: 16, marketTime: t }];
const b = buildBrief(pos, daily, idx)!;
eq('brief : gain, plus gros mouvement, même jour comparé', [Math.round(b.eur), b.moves[0].name, b.bench?.words, versus(b), b.mood], [-10, 'Beta', 'les actions européennes', 'comme', 'normale']);
const three = [{ ticker: 'A', envelopeId: 'p', name: 'Alpha', value: 10100, qty: 1 }, { ticker: 'B', envelopeId: 'p', name: 'Beta', value: 98, qty: 1 }, { ticker: 'C', envelopeId: 'p', name: 'Gamma', value: 103, qty: 1 }, { ticker: 'C', envelopeId: 'q', name: 'Gamma', value: 103, qty: 1 }] as never;
const q = (pct: number, symbol: string) => ({ pct, time: t, symbol });
eq('brief : d’abord la ligne qui compte le plus en euros, puis celle qui bouge le plus', buildBrief(three, new Map([['p|A', q(1, 'A')], ['p|B', q(-2, 'B')], ['p|C', q(3, 'C')], ['q|C', q(3, 'C')]]), idx)!.moves.map((m) => [m.name, Math.round(m.eur!)]), [['Alpha', 100], ['Gamma', 6]]);
eq('brief : rien sans cours', buildBrief(pos, new Map(), idx), null);
const alerts = [{ id: 'w', title: 'À vérifier', detail: '', kind: 'warn' }, { id: 'i', title: 'Plus tard', detail: '', kind: 'info' }] as never;
const soonest = [{ date: '2026-12-31', name: 'Réunion de la Fed', kind: 'banque' }] as never;
eq('brief : alertes d’abord, puis les dates de la plus proche à la plus lointaine', briefRows({ ...base, brokerEnvelopes: [] } as never, alerts, soonest, { date: '2026-12-30', name: 'TotalEnergies SE', eur: 12 }, '2026-12-29').map((x) => x.id), ['w', 'dividende', '2026-12-31-Réunion de la Fed', 'ferme', 'i']);
eq('brief : lignes', briefRows({ ...base, brokerEnvelopes: [{ id: 'p', name: 'PEA', kind: 'PEA', cash: 1200 }] } as never, [], [], { date: '2026-12-31', name: 'TotalEnergies SE', eur: 12 }, '2026-12-24').map((x) => x.title), ['Aujourd’hui', 'Demain', 'Vers le 31 décembre', 'Liquidités']);
// Dividendes dans la courbe : 10 titres à 100 €, le cours perd 5 € le jour où 50 € sont versés → 0 %, pas −5 %.
const buy = { id: 'o', date: '2026-06-01', side: 'buy' as const, ticker: 'X.PA', name: 'X', qty: 10, price: 100, envelopeId: 'usd', fees: 0, ttf: 0 };
const cut = new Map([['X.PA', new Map([['2026-06-01', 100], ['2026-06-10', 95], ['2026-06-11', 104.5]])]]);
const div = (id: string, date: string, extra = {}) => ({ id, date, envelopeId: 'usd', ticker: 'X.PA', name: 'X', amount: 60, ...extra });
const received = dividendsOf([buy], [{ id: 'usd', currency: 'USD', fxRate: 1.2 }], [div('a', '2026-06-20', { exDate: '2026-06-10' }), div('b', '2026-05-01'), { ...div('c', '2026-06-10'), envelopeId: 'autre' }], true);
eq('dividendes : en euros, au jour où le cours les perd, sans ceux d’avant l’achat', received, [{ date: '2026-06-10', amount: 50 }]);
eq('courbe : dividende compris', dailyPerformance({ orders: [buy], closes: cut, dividends: received }).perf.map((x) => Math.round((x.index - 1) * 1000) / 10), [0, 0, 10]);
eq('courbe : sans dividende', Math.round((dailyPerformance({ orders: [buy], closes: cut }).perf[1].index - 1) * 1000) / 10, -5);
eq('rendement : 1 an à 10 %', Math.round((rateOfReturn([{ date: '2025-12-24', amount: -1000 }], 1100, '2026-12-24')?.yearly ?? 0) * 10) / 10, 10);

// Retraite : sans rendement réel, une simple division ; sinon le capital s'épuise pile au bout des années.
const flat = project(12000, 100, 10, 2, 2, 20);
eq('retraite : sans rendement réel', [Math.round(flat.capital), Math.round(flat.fromSavings)], [24000, 100]);
const g = project(10000, 0, 10, 4, 2, 25);
eq('retraite : capital en euros d’aujourd’hui', Math.round(g.capital), Math.round(10000 * (1.04 / 1.02) ** 10));
let left = g.capital; const rm = (1.04 / 1.02) ** (1 / 12) - 1; for (let i = 0; i < 300; i++) left = left * (1 + rm) - g.fromSavings;
eq('retraite : épargne épuisée à la fin', Math.abs(left) < 0.01, true);
eq('projection et retraite : même calcul', Math.round(projection(41213, 500, realRate(4, 2), 29)[29].value), Math.round(project(41213, 500, 29, 4, 2, 25).capital));
const plan3 = { ...base, retirement: { age: 32, ageYear: 2026, leaveAge: 64, pension: 0, rate: 5, ratesV: 2 as const } };
eq('retraite : trois scénarios, à 2 points du taux moyen', Object.values(assumptions(plan3).rates), [3, 5, 7]);
eq('retraite : taux prudent saisi', assumptions({ ...plan3, retirement: { ...plan3.retirement, rateLow: 1 } }).rates.low, 1);
const old = { ...plan3, retirement: { ...plan3.retirement, rate: 8, ratesV: undefined } };
eq('retraite : anciens taux trop hauts laissés de côté', Object.values(assumptions(old).rates), [4, 6, 8]);
eq('retraite : un taux saisi ne ramène pas les anciens', [withRate(old.retirement, { rateLow: 3 }).rate, withRate(old.retirement, { rateLow: 3 }).rateLow], [undefined, 3]);
const picks: AppState = { ...base, brokerOrders: [], holdings: [], brokerEnvelopes: [{ id: 'p', name: 'PER', kind: 'PER', cash: 3000 }, { id: 'e', name: 'PEA', kind: 'PEA', cash: 5000 }], retirement: { age: 32, ageYear: 2026, leaveAge: 32, pension: 0 } };
eq('retraite : seul le PER compte au départ', retirementAccounts(picks).filter((a) => a.on).map((a) => a.name), ['PER']);
eq('retraite : un compte fermé n’est plus proposé, même coché avant', retirementAccounts({ ...picks, brokerEnvelopes: picks.brokerEnvelopes!.map((e) => (e.id === 'p' ? { ...e, cash: 0, closed: { date: '2026-12-26', total: 3000, received: 3000, cash: 3000, orders: [], deposits: [], dca: [] } } : e)), retirement: { ...picks.retirement, counts: ['broker:p', 'broker:e'] } }).map((a) => a.id).filter((id) => id.startsWith('broker')), ['broker:e']);
eq('retraite : ni les autres comptes ni le Budget', Math.round(retirementOf(picks, today)!.capital), 3000);
eq('retraite : comptes cochés, livret à son taux', Math.round(retirementOf({ ...picks, retirement: { ...picks.retirement, leaveAge: 42, counts: ['broker:e', 'savings:s'] } }, today)!.capital), Math.round(5000 * (1.06 / 1.02) ** 10 + 12000 * (1.017 / 1.02) ** 10));
const livretOnly = { ...picks, retirement: { ...picks.retirement, leaveAge: 42, monthly: 200, counts: ['savings:s'] } };
eq('retraite : livrets seuls, le montant du mois garde leur taux', Math.round(retirementOf(livretOnly, today)!.capital), Math.round(project(12000, 200, 10, 1.7, 2, 25).capital));
eq('retraite : livrets seuls, le taux des placements ne change rien', retirementOf({ ...livretOnly, retirement: { ...livretOnly.retirement, rate: 12, ratesV: 2 } }, today)!.capital, retirementOf(livretOnly, today)!.capital);
eq('retraite : livret encore vide, son taux quand même', savedParts({ ...livretOnly, savingsAccounts: [{ ...base.savingsAccounts[0], balance: 0 }] }).livretRate, 1.7);
const split = savingsSplit({ ...picks, budgetSavings: [{ id: 'a', name: 'Livret', amount: 50, target: 'savings:s' }, { id: 'b', name: 'PEA', amount: 150, target: 'broker:e' }, { id: 'c', name: 'Autre', amount: 20 }] }, 11);
eq('projection : livrets et placements séparés, versements selon leur compte', [split.livrets, split.livretMonthly, split.invested, split.monthly], [12000, 50, 8000, 170]);
eq('projection : chaque part à son taux', Math.round(projectSplit(split, 6, 2, 10)[10].value), Math.round(project(12000, 50, 10, 1.7, 2, 25).capital + project(8000, 170, 10, 6, 2, 25).capital));
eq('retraite : rien sans la pension', retirementOf({ ...base, retirement: { age: 32, ageYear: 2026, leaveAge: 64 } }, today), null);
eq('retraite : l’âge suit les années', retirementOf({ ...base, retirement: { age: 32, ageYear: 2025, leaveAge: 64, pension: 0 } }, today)?.years, 31);
// Rembourser en avance : chiffres refaits à part (script Python) pour 150 000 € à 3,6 %, 950 € par mois.
const big = { ...loansIn(base, today).running[0], property: true, due: 150000, rate: 3.6, monthly: 950, insurance: 0 };
const pre = prepayOf(big, 10000)!;
eq('avance : intérêts, frais, durée', [Math.round(pre.interest), pre.fee, lengthText(pre.monthsLess), pre.monthsLeft], [8480, 180, '1 an et 8 mois', 215]);
eq('avance : seuil et comparaison', [Math.round(pre.breakEven! * 100) / 100, Math.round(pre.placedMinusRepaid(1.7)), Math.round(pre.placedMinusRepaid(4))], [3.55, -4971, 1462]);
eq('avance : au seuil, les deux se valent', Math.abs(pre.placedMinusRepaid(pre.breakEven!)) < 0.01, true);
eq('avance : frais plafonnés à 3 % du reste dû', prepayOf({ ...big, rate: 7, due: 100000 }, 100000)!.fee, 3000);
eq('avance : crédit conso, frais au-delà de 10 000 €', [prepayOf({ ...big, property: false }, 10000)!.fee, prepayOf({ ...big, property: false }, 12000)!.fee, prepayOf({ ...big, property: false, due: 11000 }, 11000)!.fee], [0, 120, 55]);
eq('avance : tout solder', (() => { const x = prepayOf({ ...big, property: false, due: 9000, insurance: 10, monthly: 960 }, 50000)!; return [x.amount, x.monthsLess, x.insurance]; })(), [9000, 10, 100]);
eq('avance : prêt à taux zéro, rien à gagner', prepayOf({ ...big, rate: 0 }, 10000)!.breakEven, null);
eq('avance : mensualité trop faible → pas de calcul', prepayOf({ ...big, monthly: 100 }, 10000), null);
// Succession : barème en ligne directe (service-public.gouv.fr F35794), calculé tranche par tranche.
eq('succession : 100 000 € taxables en ligne directe', Math.round(scaleTax(100000, HEIRS.enfant.scale)), Math.round(8072 * 0.05 + (12109 - 8072) * 0.1 + (15932 - 12109) * 0.15 + (100000 - 15932) * 0.2));
eq('assurance vie : 152 500 € sans impôt, puis 20 % et 31,25 %', [insuredTax(152500), insuredTax(252500), insuredTax(952500)], [0, 20000, 140000 + 31250]);
const rich = { ...base, loans: [], savingsAccounts: [{ ...base.savingsAccounts[0], balance: 400000 }] };
eq('succession : marié, 2 enfants, moitié à soi', (() => { const x = estateOf({ ...rich, estate: { couple: 'marie', heirs: 'enfant', count: 2, share: 50 } })!; return [x.own, x.spouse, x.perHeir, x.tax]; })(), [200000, 50000, 75000, 0]);
eq('succession : seul, 1 enfant', Math.round(estateOf({ ...rich, estate: { couple: 'non', heirs: 'enfant', count: 1 } })!.tax), Math.round(scaleTax(300000, HEIRS.enfant.scale)));
eq('succession : marié sans enfant → pas de calcul', estateOf({ ...rich, estate: { couple: 'marie', heirs: 'frere' } }), null);

// Alertes du soir : dites une seule fois, noms et prix seulement.
const plan = { ...cleanPlan({ alerts: [{ symbol: 'SGO.PA', name: 'Saint-Gobain', v: 73, up: true, d: '2026-12-01', qty: 40 }, { symbol: 'pas un symbole !', name: 'x', v: 1, up: true, d: '2026-12-01' }], lines: [{ symbol: 'BESI.AS', name: 'BESI' }], move: 5, montant: 12000 })!, told: {} };
eq('soir : rien de plus que noms, symboles et alertes', plan, { alerts: [{ symbol: 'SGO.PA', name: 'Saint-Gobain', v: 73, up: true, d: '2026-12-01' }], lines: [{ symbol: 'BESI.AS', name: 'BESI' }], move: 5, told: {} });
const days = { 'SGO.PA': { currency: 'EUR', points: [{ date: '2026-12-22', close: 72, high: 72.5, low: 71 }, { date: '2026-12-24', close: 73.16, high: 73.4, low: 72 }] } };
const said = messagesOf(plan, days, { 'BESI.AS': -6.24 }, today);
eq('soir : alerte atteinte et gros mouvement', said.map((m) => [m.title.replace(/\u00a0/g, ' '), m.text.replace(/\u00a0/g, ' ')]), [['Saint-Gobain a atteint ton alerte à 73 €', 'Dernier cours : 73,16 €'], ['BESI perd 6,2 % aujourd’hui', 'Le détail est dans Marché du jour.']]);
eq('soir : pas deux fois', messagesOf({ ...plan, told: Object.fromEntries(said.map((m) => [m.key, '2026-12-24'])) }, days, { 'BESI.AS': -6.24 }, today), []);
eq('soir : une vieille alerte ne revient pas', messagesOf(plan, days, {}, new Date(2027, 0, 5)), []);
eq('soir : fichier abîmé refusé', [cleanPlan(null), cleanPlan({ alerts: 'x' })], [null, null]);
eq('jour de la place, sans dépendre des langues de Node (l’exe n’a que l’anglais)', [zoneDay('Europe/Paris')(Date.UTC(2027, 0, 3, 23, 30)), zoneDay('America/New_York')(Date.UTC(2027, 0, 4, 3)), zoneDay('Europe/Paris', true)(Date.UTC(2026, 11, 24, 8, 30)), zoneDay('Europe/Paris', true)(Date.UTC(2026, 11, 23, 23, 5))], ['2027-01-04', '2027-01-03', '2026-12-24T09:00', '2026-12-24T00:00']);
eq('nombres du soir', [frNumber(1234.5), frNumber(73), frNumber(0.126), frNumber(6.24, 1)], ['1\u202f234,5', '73', '0,13', '6,2']);
eq('bilan du mois : prêt les dix premiers jours', [readyMonth([{ date: '2026-12-02' }, { date: '2026-12-30' }], new Date(2027, 0, 1)), readyMonth([{ date: '2026-12-02' }, { date: '2026-12-30' }], new Date(2027, 0, 11)), readyMonth([{ date: '2026-12-30' }], new Date(2027, 0, 1))], ['2026-12', null, null]);

console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
