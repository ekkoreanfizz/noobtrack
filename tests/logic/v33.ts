// 1.9.24 : mois réel du Budget (relevé importé). Données fictives.
import { countAsIncome, lastImported, realMonth } from '@/budgetReal';
import { defaultYearState } from '@/defaults';
import { proposeCategory, type StatementOp } from '@/statementImport';
import type { AppState, RealOp } from '@/types';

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
