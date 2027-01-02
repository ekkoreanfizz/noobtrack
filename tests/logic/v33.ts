// 1.9.24 : mois réel du Budget (relevé importé). Données fictives.
import { applyFrom, carryOldBudget, getMonthData } from '@/budgetPlan';
import { countAsIncome, lastImported, realGroups, realMonth } from '@/budgetReal';
import { reserveOf } from '@/reserve';
import { defaultYearState } from '@/defaults';
import { proposeCategory, type StatementOp } from '@/statementImport';
import type { AppState, BudgetExpense, RealOp } from '@/types';

const ok = (name: string, cond: boolean) => console.log(cond ? 'OK' : 'KO', name);
const op = (date: string, amount: number, category: string): RealOp => ({ id: date + amount, date, label: category, raw: category, amount, category, key: date + amount });
const today = new Date(2027, 0, 4);
const s: AppState = { ...defaultYearState(2026),
  realOps: [op('2026-11-28', 2000, 'Revenu'), op('2026-11-03', -500, 'Alimentation'), op('2026-11-09', 40, 'Alimentation'), op('2026-11-05', -300, 'Virement (exclu)'), op('2026-12-02', -10, 'Loisirs')],
  savingsAccounts: [{ id: 'la', name: 'Livret A', rate: 1.7, ceiling: 22950, balance: 0 }] as AppState['savingsAccounts'],
  savingsDeposits: [{ id: 'd', accountId: 'la', amount: 300, date: '2026-11-05' }] as AppState['savingsDeposits'],
  budgetSavings: [{ id: 'a', name: 'Livret A', amount: 200, target: 'savings:la' }, { id: 'b', name: 'Livret A bis', amount: 100, target: 'savings:la' }, { id: 'c', name: 'PEA', amount: 50 }] };
const r = realMonth(s, 2026, 10, today)!;
ok('budget réel : remboursement déduit des dépenses', r.spent === 460);
ok('budget réel : deux lignes vers le même compte comptées une fois', r.saved === 300);
ok('budget réel : reste = revenus − dépenses − épargne, virements à part', r.left === 1240 && r.transfers === -300);
ok('budget réel : ligne sans compte signalée', r.unlinked.join() === 'PEA');
ok('budget réel : rien sans relevé', realMonth(s, 2026, 9, today) === null);
const last = (d: Date) => { const m = lastImported(s, d); return m && `${m.year}-${m.month + 1}`; };
ok('ouverture en janvier : décembre', last(today) === '2026-12');
ok('ouverture en décembre : novembre, mois terminé', last(new Date(2026, 11, 20)) === '2026-11');
ok('ouverture en novembre : le mois en cours s’il est le seul importé', last(new Date(2026, 10, 30)) === '2026-11');
ok('ouverture sans relevé', lastImported({ realOps: [] }, today) === null);
const v = (label: string, amount: number): StatementOp => ({ date: '2026-12-28', raw: `VIR ${label}`, label, kind: 'virement', amount });
ok('salaire reconnu à son nom', proposeCategory(v('SALAIRE DECEMBRE', 2000)) === 'Revenu');
ok('virement reçu sans nom de salaire : laissé de côté', proposeCategory(v('SOCIETE FICTIVE', 2000)) === 'Virement (exclu)');
ok('virement envoyé jamais un revenu', proposeCategory(v('SOCIETE FICTIVE', -20), { 'SOCIETE FICTIVE': 'Revenu' }) === 'Virement (exclu)');
const w: AppState = { ...s, realOps: [{ ...op('2026-12-28', 2000, 'Virement (exclu)'), label: 'Société X' }, { ...op('2026-11-28', 1900, 'Virement (exclu)'), label: 'Société X' }, { ...op('2026-12-05', -50, 'Virement (exclu)'), label: 'Société X' }] };
const rec = realMonth(w, 2026, 11, today)!.received!;
const w2 = countAsIncome(w, rec);
ok('« oui, le compter » : tous les mois reçus, pas les envois', realMonth(w2, 2026, 11, today)!.income === 2000 && realMonth(w2, 2026, 10, today)!.income === 1900 && w2.realOps![2].category === 'Virement (exclu)');

// D'un mois à l'autre : un changement vaut pour la suite, jamais pour les mois d'avant.
const plan = (amount: number, more: BudgetExpense[] = []) => [{ id: 'l', name: 'Loyer', category: 'Loyer', kind: 'fixe' as const, amount }, ...more];
const elec: BudgetExpense = { id: 'e', name: 'Électricité', category: 'Énergie', kind: 'fixe', amount: 80 };
const b0: AppState = { ...s, incomeSources: [], budgetSavings: [], budgetExpenses: plan(700), budgetMonths: { 8: { incomeSources: [], budgetSavings: [], budgetExpenses: plan(650) } } };
const of = (x: AppState, m: number) => getMonthData(x, m).budgetExpenses.map((e) => `${e.id}${e.amount}`).join();
const was = getMonthData(b0, 4);
const b1 = applyFrom(b0, 4, was, { ...was, budgetExpenses: plan(720, [elec]) });
ok('dépense ajoutée en mai : là en mai, juin et décembre', of(b1, 4) === 'l720,e80' && of(b1, 5) === 'l720,e80' && of(b1, 11) === 'l720,e80');
ok('les mois d’avant gardent leurs montants', of(b1, 0) === 'l700' && of(b1, 3) === 'l700');
ok('un montant déjà différent plus tard reste, la nouvelle ligne arrive', of(b1, 8) === 'l650,e80');
const b2 = applyFrom(b1, 6, getMonthData(b1, 6), { ...getMonthData(b1, 6), budgetExpenses: plan(720) });
ok('dépense supprimée en juillet : gardée en juin, partie ensuite', of(b2, 5) === 'l720,e80' && of(b2, 6) === 'l720' && of(b2, 8) === 'l650');
ok('année suivante : tous les mois changent', of(applyFrom(b0, -1, was, { ...was, budgetExpenses: plan(720, [elec]) }), 0) === 'l720,e80');

// Lignes restées en décembre avec l'ancienne règle : reprises une seule fois.
const dec: AppState = { ...b0, budgetMonths: { 11: { incomeSources: [{ id: 'i', name: 'Salaire', amount: 2000 }], budgetSavings: [], budgetExpenses: plan(710, [elec, { ...elec, id: 'z', name: 'Eau', amount: 0 }, { ...elec, id: 'd', name: 'telephone', amount: 20 }]) } } };
const jan: AppState = { ...b0, budgetMonths: {}, budgetExpenses: plan(700, [{ ...elec, id: 't', name: 'Téléphone', amount: 15 }]) };
const c1 = carryOldBudget({ currentYear: 2027, years: { 2026: dec, 2027: jan } });
ok('décembre repris en janvier, sans doublon ni montant changé', of(c1.years[2027], 0) === 'l700,t15,e80' && c1.years[2027].incomeSources.length === 1 && c1.years[2026] === dec);
ok('repris une seule fois', carryOldBudget(c1) === c1);

// Réserve : le plus élevé du budget prévu et des vrais relevés.
const rs: AppState = { ...b0, budgetMonths: {}, loans: [], realEstateAssets: [], savingsAccounts: [{ id: 's', name: 'Livret A', rate: 1, ceiling: 1, balance: 6000 }] as AppState['savingsAccounts'], realOps: [op('2026-12-03', -1000, 'Alimentation'), op('2026-11-03', -1400, 'Loisirs'), op('2027-01-02', -9000, 'Loisirs')] };
const re = reserveOf(rs, 0, new Date(2027, 0, 5))!;
ok('réserve : moyenne des relevés finis quand elle dépasse le budget', re.spend === 1200 && re.months === 5 && re.from.join() === '2026-11,2026-12');
const re2 = reserveOf({ ...rs, budgetExpenses: plan(1500) }, 0, new Date(2027, 0, 5))!;
ok('réserve : le budget quand il est plus élevé', re2.spend === 1500 && !re2.from.length);
const g = realGroups(s, realMonth(s, 2026, 10, today)!).groups;
ok('anneau d’un mois importé : même total que le bandeau', Math.round(g.slice(0, 2).flatMap((x) => x.items).reduce((t, i) => t + i.value, 0)) === 460);
const back = { ...s, realOps: [...s.realOps!, op('2026-11-12', 90, 'Loisirs')] }, rb = realMonth(back, 2026, 10, today)!, gb = realGroups(back, rb), total = (l: { value: number }[]) => l.reduce((t, i) => t + i.value, 0);
ok('remboursement seul : compté comme reçu, le flux tombe juste', gb.received === 2090 && total(gb.incomes) === total(gb.groups.flatMap((x) => x.items)));
