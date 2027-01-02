/** Catégories du Budget : ordre, anciens noms, remboursements. Opérations inventées. */
import { FIXED_CATEGORIES, VARIABLE_CATEGORIES, categoryOfName, follows, otherCategories, renameCategories, ruleFor, spendCategories } from '@/budgetCategories';
import { defaultYearState } from '@/defaults';
import { countAsIncome, realMonth } from '@/budgetReal';
import { REFUND, proposeCategory, type StatementOp } from '@/statementImport';
import type { AppState, RealOp } from '@/types';

let good = 0, bad = 0;
const ok = (n: string, c: boolean) => { if (c) good++; else { bad++; console.log('KO ', n); } };
const S = defaultYearState(2026);
const op = (id: string, label: string, amount: number, category: string): RealOp => ({ id, date: '2026-11-10', label, raw: label, amount, category, key: id });
const st = (label: string, amount: number, kind: StatementOp['kind'] = 'carte'): StatementOp => ({ date: '2026-12-01', raw: label, label, kind, amount });

const all = spendCategories({ ...S, customVariableCategories: ['École de musique', 'Zoo'], customFixedCategories: ['Transports'] });
ok('ordre alphabétique, accents compris, « Autre » à la fin', all[0] === 'Abonnements' && all.indexOf('Eau') < all.indexOf('École de musique') && all.indexOf('École de musique') < all.indexOf('Énergie') && all.indexOf('Zoo') === all.length - 2 && all.at(-1) === 'Autre');
ok('aucun doublon', new Set(all).size === all.length);
ok('listes du budget prévu', FIXED_CATEGORIES.at(-1) === 'Autre Fixe' && VARIABLE_CATEGORIES.at(-1) === 'Autre Variable' && FIXED_CATEGORIES[0] === 'Abonnements');
ok('Remboursement : argent reçu seulement', otherCategories(5).includes(REFUND) && !otherCategories(-5).includes(REFUND));
ok('catégorie devinée au nom de la ligne', categoryOfName('Loyer', 'fixe') === 'Loyer' && categoryOfName('Électricité', 'fixe') === 'Énergie' && categoryOfName('', 'courante') === 'Autre Variable');

/* Anciens noms. */
const { budgetCategories: _flag, ...before } = S;
const line = (category: string) => ({ id: category, name: 'x', category, kind: 'fixe' as const, amount: 10 });
const old = { ...before, budgetExpenses: [line('Internet/Tél'), line('Autre Fixe')], budgetMonths: { 3: { incomeSources: [], budgetSavings: [], budgetExpenses: [line('Transport (abonnement)')] } },
  realOps: [op('a', 'BAR', -12, 'Sorties'), op('b', 'PARC', -5, 'Zoo')], merchantRules: { BAR: 'Sorties', ECOLE: 'Garde / école' } } as AppState;
const neu = renameCategories(old);
ok('tout suit les nouveaux noms', neu.budgetExpenses.map((e) => e.category).join() === 'Internet et téléphone,Autre Fixe' && neu.budgetMonths[3]!.budgetExpenses[0].category === 'Transports'
  && neu.realOps!.map((o) => o.category).join() === 'Loisirs,Zoo' && neu.merchantRules!.BAR === 'Loisirs' && neu.merchantRules!.ECOLE === 'Garde et école');
ok('montants inchangés', realMonth(neu, 2026, 10)!.spent === realMonth(old, 2026, 10)!.spent);
const mine = { ...neu, realOps: [op('c', 'BAR', -9, 'Sorties')] };
ok('une seule fois : « Sorties » recréée ensuite reste', renameCategories(mine) === mine);

/* Remboursement. */
const buy = op('1', 'AMAZON', -80, 'Shopping'), back = op('2', 'AMAZON', 30, 'Shopping');
ok('le remboursement ne déplace pas les achats', follows(back, back, REFUND) && !follows(buy, back, REFUND));
ok('changer l’achat ne touche pas le remboursement', !follows({ ...back, category: REFUND }, buy, 'Maison') && follows(buy, buy, 'Maison'));
ok('revenir en arrière non plus', !follows(buy, { ...back, category: REFUND }, 'Cadeaux'));
const rules = { ...ruleFor(buy, 'Maison'), ...ruleFor(back, REFUND) };
ok('retenu dans chaque sens', proposeCategory(st('AMAZON', -10), rules) === 'Maison' && proposeCategory(st('AMAZON', 10), rules) === REFUND);
const m = realMonth({ ...S, realOps: [buy, { ...back, category: REFUND }] }, 2026, 10)!;
ok('déduit des dépenses, pas un revenu', m.spent === 50 && m.income === 0);
const pal = { ...S, realOps: [op('3', 'AMI', 20, 'Virement (exclu)')], merchantRules: { 'AMI+': 'Virement (exclu)' } };
ok('« C’est un revenu » l’emporte ensuite', proposeCategory(st('AMI', 20, 'virement'), countAsIncome(pal, pal.realOps[0]).merchantRules) === 'Revenu');

console.log(`catégories du budget : ${good} OK, ${bad} KO`);
if (bad) process.exit(1);
