/** Objectifs par catégorie du Budget : un seul montant avec les dépenses courantes prévues. Chiffres inventés. */
import { canHaveGoal, usualSpent, withGoal } from '@/budgetGoals';
import type { BudgetExpense, RealOp } from '@/types';

let good = 0, bad = 0;
const ok = (n: string, c: boolean) => { if (c) good++; else { bad++; console.log('KO ', n); } };
const line = (id: string, category: string, amount: number, kind: BudgetExpense['kind'] = 'courante'): BudgetExpense => ({ id, name: id, category, kind, amount });
const amounts = (l: BudgetExpense[]) => l.map((e) => `${e.id}:${e.amount}`).join();

const made = withGoal([line('a', 'Loisirs', 50)], 'Courses', 300);
ok('nouvel objectif : une dépense courante du même nom', made.length === 2 && made[1].name === 'Courses' && made[1].kind === 'courante' && made[1].amount === 300);
ok('« Autre » gardé comme « Autre Variable »', withGoal([], 'Autre', 40)[0].category === 'Autre Variable');
const two = [line('marché', 'Courses', 50), line('drive', 'Courses', 250), line('a', 'Loisirs', 50)];
ok('changé sur la plus grosse ligne', amounts(withGoal(two, 'Courses', 320)) === 'marché:50,drive:270,a:50');
ok('plus bas que les autres lignes : en proportion, rien de perdu', amounts(withGoal(two, 'Courses', 30)) === 'marché:5,drive:25,a:50');
const third = withGoal([line('a', 'X', 10), line('b', 'X', 10), line('c', 'X', 10)], 'X', 10);
ok('centimes : le total tombe juste', Math.abs(third.reduce((s, e) => s + e.amount, 0) - 10) < 1e-9);
ok('retiré', amounts(withGoal(two, 'Courses', 0)) === 'a:50');
const mixed = [line('abo', 'Transports', 60, 'fixe'), line('essence', 'Transports', 90)];
ok('la part fixe compte dans l’objectif et ne bouge pas', amounts(withGoal(mixed, 'Transports', 200)) === 'abo:60,essence:140');
ok('sous la part fixe : rien ne change', withGoal(mixed, 'Transports', 60) === mixed);
ok('retiré : la dépense fixe reste', amounts(withGoal(mixed, 'Transports', 0)) === 'abo:60');
ok('ligne à zéro reprise', amounts(withGoal([line('c', 'Courses', 0)], 'Courses', 300)) === 'c:300');
ok('pas d’objectif sur un loyer, un remboursement ou « À classer »', !canHaveGoal('Loyer') && !canHaveGoal('Remboursement') && !canHaveGoal('À classer') && canHaveGoal('Restaurants'));

const op = (date: string, amount: number, category = 'Courses'): RealOp => ({ id: date + amount, key: date + amount, date, label: 'x', raw: 'x', amount, category });
const realOps = [op('2026-08-02', -900), op('2026-09-02', -300), op('2026-10-02', -330), op('2026-10-09', 30), op('2026-11-02', -60, 'Loisirs'), op('2026-12-02', -999)];
const u = usualSpent({ realOps }, 'Courses', '2026-12')!;
ok('moyenne des 3 mois d’avant, remboursement déduit, mois sans achat compris', u.months === 3 && u.amount === 200);
ok('aucun mois avant : pas de moyenne', usualSpent({ realOps }, 'Courses', '2026-08') === null);

console.log(`objectifs : ${good} OK, ${bad} KO`);
if (bad) process.exit(1);
