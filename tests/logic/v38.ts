/** 1.9.31 : un prêt racheté ou renégocié garde son passé ; échéancier, Crédits, Budget et Bilan suivent. */
import type { AppState, RealEstateAsset } from '@/types';
import { changeLoan, compareLoans, dueIn, firstChange, loanPeriods, maxPenalty, monthsLeft, undoLoanChange, type LoanChange } from '@/loanChange';
import { currentRemaining, loanEnd, loanSchedule, syncCredits } from '@/realEstate';
import { loansOf } from '@/loans';
import { loanExpenses } from '@/budgetPlan';
import { computeBilan } from '@/bilan';
import { defaultYearState } from '@/defaults';

let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown, tol = 0.01) => {
  const good = typeof got === 'number' && typeof want === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (good) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(got)} au lieu de ${JSON.stringify(want)}`); }
};
const today = new Date(2026, 11, 25, 12);
const flat: RealEstateAsset = {
  id: 'f', name: 'Appartement', kind: 'Résidence principale', estimatedValue: 264000, purchasePrice: 230000, purchaseDate: '2023-11-10', monthlyRent: 0, monthlyCharges: 120,
  loanInitialCapital: 200000, loanRate: 4.2, loanDurationMonths: 300, loanMonthlyPayment: 1077.88, loanMonthlyInsurance: 30, loanStart: '2023-11', remainingCredit: 0,
};
flat.remainingCredit = currentRemaining(flat, today);
const c: LoanChange = { how: 'rachat', month: '2026-12', rate: 3.1, months: 263, insurance: 30, fees: 6687.11, feesInLoan: false };

// Comparaison, recalculée ici autrement : somme des mensualités d'une formule fermée.
const due = dueIn(flat, '2026-12');
eq('restant dû au changement', due, currentRemaining(flat, today));
eq('mois restants', monthsLeft(flat, '2026-12'), 263);
const pay = (k: number, r: number, n: number) => (k * r / 1200) / (1 - (1 + r / 1200) ** -n);
const cmp = compareLoans(flat, c)!;
eq('mensualité avant', cmp.before, 1107.88);
eq('mensualité après', cmp.after, pay(due, 3.1, 263) + 30);
eq('coût restant avant', cmp.costBefore, 1077.88 * 263 + 30 * 263 - due, 5);
eq('coût restant après, frais compris', cmp.costAfter, (pay(due, 3.1, 263) + 30) * 263 + 6687.11 - due, 0.05);
eq('gain = écart des coûts', cmp.gain, cmp.costBefore - cmp.costAfter);
eq('pénalité : 6 mois d’intérêts', maxPenalty(185100.36, 4.2), 3887.11);
eq('pénalité : jamais plus de 3 %', maxPenalty(100000, 8), 3000);
eq('sans frais et taux plus bas : gagnant tout de suite', compareLoans(flat, { ...c, fees: 0 })!.wonBack, 0);
const wb = cmp.wonBack!;
eq('frais rattrapés après quelques mois', wb > 12 && wb < 60, true);
eq('même taux avec des frais : jamais rattrapés', compareLoans(flat, { ...c, rate: 4.2 })!.wonBack, null);
eq('même prêt, sans frais : ni gain ni perte', compareLoans(flat, { ...c, rate: 4.2, fees: 0 })!.gain, 0, 5);
eq('frais ajoutés au prêt : ils portent intérêt', compareLoans(flat, { ...c, feesInLoan: true })!.gain < cmp.gain, true);
eq('durée absente : rien', compareLoans(flat, { ...c, months: 0 }), null);

// Après le changement
const next = changeLoan(flat, c, today);
eq('restant dû : inchangé si les frais sont payés à part', next.remainingCredit, due);
eq('budget : nouvelle mensualité', next.loanMonthlyPayment, pay(due, 3.1, 263));
const rows = loanSchedule(next)!;
eq('échéancier : 37 mois passés + 263', rows.length, 37 + 263);
eq('échéancier : pas de mois en double', new Set(rows.map((r) => r.month)).size, rows.length);
eq('échéancier : décembre 2026 = restant dû', rows.find((r) => r.month === '2026-12')!.remaining, due);
eq('échéancier : finit à zéro', rows.at(-1)!.remaining, 0);
eq('échéancier : tout le capital est remboursé une fois', rows.reduce((s, r) => s + r.principal, 0), 200000, 1);
eq('échéancier : intérêts de janvier au nouveau taux', rows.find((r) => r.month === '2027-01')!.interest, due * 3.1 / 1200);
eq('fin : dernière ligne', loanEnd(next), rows.at(-1)!.month);
const inLoan = changeLoan(flat, { ...c, feesInLoan: true }, today);
eq('frais dans le prêt : le restant dû monte d’autant', inLoan.remainingCredit, due + 6687.11);
const later = new Date(2028, 5, 1, 12);
eq('restant dû plus tard = échéancier', currentRemaining(next, later), rows.find((r) => r.month === '2028-06')!.remaining, 0.05);
const synced = syncCredits({ realEstateAssets: [next] } as unknown as AppState, later) as AppState;
eq('mise à jour du mois : passé gardé', synced.realEstateAssets[0].pastLoans?.length, 1);
eq('mise à jour du mois : rien d’ajouté', synced.realEstateAssets[0].creditCheckpoint, undefined);
const twice = changeLoan(next, { ...c, how: 'renego', month: '2028-06', rate: 2.5, months: 200, fees: 500 }, later);
eq('deux changements : 37 + 18 + 200', loanSchedule(twice)!.length, 37 + 18 + 200);
eq('deux changements : tout remboursé', loanSchedule(twice)!.reduce((s, r) => s + r.principal, 0), 200000, 1);
eq('barre : trois périodes', loanPeriods(twice, loanEnd(twice), later).map((p) => [p.rate, p.months, p.done]), [[4.2, 37, 1], [3.1, 18, 1], [2.5, 200, 0]]);
const back = undoLoanChange(next, today);
eq('retour en arrière : comme avant', [back.loanRate, back.loanDurationMonths, back.loanStart, back.pastLoans, back.remainingCredit], [4.2, 300, '2023-11', undefined, flat.remainingCredit]);
eq('retour en arrière sur deux', undoLoanChange(twice, later).pastLoans?.length, 1);

// Un prêt corrigé avec le tableau de la banque
const fixed = { ...flat, creditCheckpoint: { date: '2026-06-01', value: 188000 } };
eq('jamais avant la correction', firstChange(fixed, '2026-12'), '2026-06');
eq('jamais avant le début', firstChange(flat, '2026-12'), '2023-11');
const fixedNext = changeLoan(fixed, c, today);
eq('correction gardée dans le passé', loanSchedule(fixedNext)!.find((r) => r.month === '2026-06')!.remaining, 188000);
eq('nouveau prêt sans correction', fixedNext.creditCheckpoint, undefined);

// Crédits, Budget, Bilan
const base: AppState = { ...defaultYearState(2026), brokerOrders: [], dividends: [], holdings: [], brokerEnvelopes: [], savingsDeposits: [], savingsAccounts: [], incomeSources: [], budgetExpenses: [], budgetMonths: {}, loans: [], realEstateAssets: [flat] };
const mid = changeLoan(flat, { ...c, month: '2026-09', months: 266, feesInLoan: true }, today);
const S = { ...base, realEstateAssets: [mid] };
const view = loansOf(S, today).running[0];
eq('Crédits : nouveau taux', view.rate, 3.1);
eq('Crédits : part remboursée du prêt d’origine', view.repaid!, (200000 - mid.remainingCredit) / 200000, 1e-6);
eq('Budget de septembre : ancienne mensualité', loanExpenses(S, '2026-09')[0].amount, 1107.88);
eq('Budget d’octobre : nouvelle mensualité', loanExpenses(S, '2026-10')[0].amount, mid.loanMonthlyPayment + 30);
eq('Budget type : mensualité d’aujourd’hui', loanExpenses(S)[0].amount, mid.loanMonthlyPayment + 30);
const net = (d: number) => 264000 - d;
const snap = (date: string, realEstate: number) => ({ date, total: realEstate, savings: 0, investments: 0, employeeSavings: 0, realEstate });
const b = computeBilan(S, [snap('2026-08-31', net(dueIn(flat, '2026-08'))), snap('2026-09-30', net(dueIn(mid, '2026-09')))], 2026, 8, today);
const part = (l: string) => b.parts.find((p) => p.label === l)?.value;
eq('Bilan : capital remboursé en septembre', part('Crédit remboursé (capital)'), loanSchedule(flat)!.find((r) => r.month === '2026-09')!.principal, 0.05);
eq('Bilan : frais ajoutés au prêt', part('Frais ajoutés à ton prêt'), -6687.11);
eq('Bilan : le bien n’a pas changé de valeur', part('Valeur de tes biens immobiliers'), undefined);
eq('Bilan : la dépense prévue est celle d’avant', b.spentPlanned, 1107.88);
console.log(`1.9.31 changement de prêt : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
