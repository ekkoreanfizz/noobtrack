/** Categories of the Budget: the lists offered (alphabetical order, « Autre » last), and the names used before. */
import type { AppState, BudgetExpense, RealOp } from '@/types';
import { INCOME, REFUND, TRANSFER, UNSORTED, merchantKey } from '@/statementImport';

const FIXED = [
  'Loyer', 'Crédits', 'Copropriété', 'Énergie', 'Eau', 'Assurances', 'Mutuelle', 'Internet et téléphone', 'Abonnements',
  'Transports', 'Impôts', 'Cotisations', 'Garde et école', 'Pension versée', 'Autre Fixe',
];
const VARIABLE = [
  'Courses', 'Restaurants', 'Transports', 'Carburant', 'Loisirs', 'Sport', 'Voyages', 'Shopping', 'Vêtements', 'Santé',
  'Beauté', 'Maison', 'Enfants', 'Animaux', 'Cadeaux', 'Dons', 'Autre Variable',
];

/** « Autre Fixe » and « Autre Variable » are kept apart in the data, shown as « Autre ». */
export const shownCategory = (c: string) => c.replace(/^Autre (Fixe|Variable)$/, 'Autre');
const sorted = (list: string[]) => [...new Set(list)].sort((a, b) => {
  const x = shownCategory(a) === 'Autre', y = shownCategory(b) === 'Autre';
  return x !== y ? (x ? 1 : -1) : a.localeCompare(b, 'fr');
});

export const FIXED_CATEGORIES = sorted(FIXED);
export const VARIABLE_CATEGORIES = sorted(VARIABLE);
export const getFixedCategories = (custom: string[] = []) => sorted([...FIXED, ...custom]);
export const getVariableCategories = (custom: string[] = []) => sorted([...VARIABLE, ...custom]);

/** Every expense category an operation can go to. */
export const spendCategories = (s: Pick<AppState, 'customFixedCategories' | 'customVariableCategories'>) =>
  sorted([...VARIABLE, ...FIXED, ...s.customVariableCategories, ...s.customFixedCategories].map(shownCategory));
/** What is not an expense. A refund is money received only. */
export const otherCategories = (amount: number) => [...(amount > 0 ? [REFUND] : []), INCOME, TRANSFER, UNSORTED];

/** Category of a new planned line whose name says it (« Loyer », « Électricité »), else « Autre ». */
const SAME: Record<string, string> = { Électricité: 'Énergie', Téléphone: 'Internet et téléphone' };
export function categoryOfName(name: string, kind: BudgetExpense['kind']): string {
  const c = SAME[name] ?? name;
  return (kind === 'fixe' ? FIXED : VARIABLE).includes(c) ? c : kind === 'fixe' ? 'Autre Fixe' : 'Autre Variable';
}

/* ── A category chosen for an operation ── */

/** « Remboursement » concerns the money received only: what is paid to the same shop keeps its own category. */
const receivedOnly = (o: Pick<RealOp, 'amount' | 'category'>, category: string) => o.amount > 0 && (category === REFUND || o.category === REFUND);

/** True when `x` follows the category just chosen for `o`: same payee, and same direction for a refund. */
export const follows = (x: Pick<RealOp, 'label' | 'amount' | 'category'>, o: Pick<RealOp, 'label' | 'amount' | 'category'>, category: string) =>
  merchantKey(x.label) === merchantKey(o.label) && (receivedOnly(o, category) ? x.amount > 0 : !(x.amount > 0 && x.category === REFUND));

/** The choice to remember for the next statements. « + » = money received from that payee. */
export const ruleFor = (o: Pick<RealOp, 'label' | 'amount' | 'category'>, category: string): Record<string, string> =>
  ({ [merchantKey(o.label) + (receivedOnly(o, category) ? '+' : '')]: category });

/* ── Names used up to 1.9.49 ── */

const RENAMED = new Map(Object.entries({
  'Charges de copropriété': 'Copropriété', 'Internet/Tél': 'Internet et téléphone', 'Garde / école': 'Garde et école', 'Beauté / soins': 'Beauté',
  'Transport (abonnement)': 'Transports', Sorties: 'Loisirs',
}));
const now = (c: string) => RENAMED.get(c) ?? c;

/** Moves everything already sorted to the new names, once (a category « Sorties » created later stays). */
export function renameCategories(s: AppState): AppState {
  if (s.budgetCategories === 2) return s;
  const lines = (l?: BudgetExpense[]) => (l ?? []).map((e) => ({ ...e, category: now(e.category) }));
  return {
    ...s, budgetCategories: 2,
    budgetExpenses: lines(s.budgetExpenses),
    budgetMonths: Object.fromEntries(Object.entries(s.budgetMonths ?? {}).map(([m, d]) => [m, d && { ...d, budgetExpenses: lines(d.budgetExpenses) }])),
    ...(s.realOps ? { realOps: s.realOps.map((o) => ({ ...o, category: now(o.category) })) } : {}),
    ...(s.merchantRules ? { merchantRules: Object.fromEntries(Object.entries(s.merchantRules).map(([k, c]) => [k, now(c)])) } : {}),
  };
}
