import type { AppState, RealOp } from '@/types';
import { accountMoves, getMonthData, savedInMonth } from '@/budgetPlan';
import { getFixedCategories, getVariableCategories } from '@/budgetCategories';
import type { FlowGroup } from '@/components/BudgetFlow';
import { INCOME, TRANSFER, merchantKey } from '@/statementImport';
import { ownTransfers } from '@/ownTransfers';

/** What a month was really like: income and expenses of the imported statement, money paid into the accounts linked to the budget. */
export interface RealMonth {
  /** AAAA-MM. */
  ym: string; income: number; spent: number; saved: number;
  /** Income − expenses − money paid in. */
  left: number;
  /** Net of the transfers left out of the statement: neither income nor expense. */
  transfers: number;
  /** The largest transfer received and left out, unless it comes from the user's other bank: maybe a salary. */
  received: RealOp | null;
  ops: number;
  /** Planned savings lines not linked to an account: what was paid in for them is not known. */
  unlinked: string[];
}

export const ymOf = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`;

/** Null without a statement for that month. */
export function realMonth(state: AppState, year: number, month: number, today = new Date()): RealMonth | null {
  const ym = ymOf(year, month);
  const ops = (state.realOps ?? []).filter((o) => o.date.startsWith(ym));
  if (!ops.length) return null;
  const sum = (keep: (c: string) => boolean) => ops.reduce((s, o) => (keep(o.category) ? s + o.amount : s), 0);
  const income = sum((c) => c === INCOME);
  const own = ownTransfers(state.realOps ?? []);
  // Refunds count back.
  const spent = -sum((c) => c !== INCOME && c !== TRANSFER);
  // Two lines can feed the same account: counted once.
  const lines = (getMonthData(state, month).budgetSavings ?? []).filter((s) => s.amount > 0 || s.target);
  const known = (t?: string) => savedInMonth(state, t, year, month, today) !== null;
  const targets = [...new Set(lines.map((s) => s.target).filter(Boolean))];
  const paid = targets.map((t) => savedInMonth(state, t, year, month, today)).filter((p) => p !== null);
  const linked = paid.reduce((s, p) => s + p.paid, 0);
  // Money taken out of an account the same month was only moved, once what went into the accounts not linked is set aside.
  const { put, out } = accountMoves(state, ym);
  const saved = Math.max(0, linked - Math.max(0, out - Math.max(0, put - linked)));
  return { ym, income, spent, saved, left: income - spent - saved, transfers: sum((c) => c === TRANSFER), received: ops.filter((o) => o.category === TRANSFER && o.amount > 0 && !own.has(o.id)).sort((a, b) => b.amount - a.amount)[0] ?? null, ops: ops.length, unlinked: lines.filter((s) => !known(s.target)).map((s) => s.name || 'une ligne sans nom') };
}

/** Where the money of a month with a statement really went, for the ring and the flow: a category is fixed when it is only one of the fixed expenses. Refunds that no expense takes in come as money received, so that the drawing falls right. */
export function realGroups(state: AppState, real: RealMonth): { received: number; incomes: { label: string; value: number }[]; groups: FlowGroup[] } {
  const varied = new Set(getVariableCategories(state.customVariableCategories)), fixedCats = new Set(getFixedCategories(state.customFixedCategories).filter((c) => !varied.has(c))), by = new Map<string, number>();
  for (const o of state.realOps ?? []) if (o.date.startsWith(real.ym) && o.category !== INCOME && o.category !== TRANSFER) by.set(o.category, (by.get(o.category) ?? 0) - o.amount);
  const items = (fixed: boolean) => [...by].filter(([c, v]) => v > 0 && fixedCats.has(c) === fixed).map(([label, value]) => ({ label, value }));
  const one = (label: string, value: number) => (value > 0 ? [{ label, value }] : []);
  const refunds = [...by.values()].reduce((s, v) => s - Math.min(0, v), 0);
  return {
    received: real.income > 0 ? real.income + refunds : 0,
    incomes: [...(real.income > 0 ? one('Revenus', real.income) : one('Revenus pas repérés', real.spent + real.saved)), ...one('Remboursements', refunds)],
    groups: [
      { id: 'fixes', label: 'Dépenses fixes', items: items(true) },
      { id: 'courantes', label: 'Dépenses courantes', items: items(false) },
      { id: 'epargne', label: 'Épargne', items: one('Versée sur tes comptes', real.saved) },
      { id: 'reste', label: 'Reste', items: real.income > 0 ? one('Reste', real.left) : [] },
    ],
  };
}

/** The month the page opens on: the last finished month with a statement (it is imported once the month is over), else the last one with a statement. */
export function lastImported(state: Pick<AppState, 'realOps'>, today = new Date()): { year: number; month: number } | null {
  const now = ymOf(today.getFullYear(), today.getMonth());
  const all = [...new Set((state.realOps ?? []).map((o) => o.date.slice(0, 7)))].filter((ym) => ym <= now).sort();
  const ym = all.filter((x) => x < now).pop() ?? all.pop();
  return ym ? { year: Number(ym.slice(0, 4)), month: Number(ym.slice(5)) - 1 } : null;
}

/** The largest payee paid by transfer that month and left out of the expenses, as long as the user has not said what it is (a rent?). */
export function sentToAsk(state: AppState, ym: string): { label: string; amount: number; count: number } | null {
  const by = new Map<string, { label: string; amount: number; count: number }>(), own = ownTransfers(state.realOps ?? []);
  for (const o of state.realOps ?? []) {
    const key = merchantKey(o.label);
    if (!o.date.startsWith(ym) || o.amount >= 0 || o.category !== TRANSFER || own.has(o.id) || state.merchantRules?.[key]) continue;
    const s = by.get(key) ?? { label: o.label, amount: 0, count: 0 };
    by.set(key, { ...s, amount: s.amount - o.amount, count: s.count + 1 });
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount)[0] ?? null;
}

/** Answer to « C’est une dépense ? »: a category, or `TRANSFER` for the user's own accounts. Holds for every month and the next statements. */
export function answerSent(state: AppState, label: string, category: string): AppState {
  const key = merchantKey(label);
  return { ...state,
    realOps: (state.realOps ?? []).map((o) => (o.amount < 0 && o.category === TRANSFER && merchantKey(o.label) === key ? { ...o, category } : o)),
    merchantRules: { ...(state.merchantRules ?? {}), [key]: category } };
}

/** « C’est un revenu »: every transfer received from that payee counts as income, and the next statements too. */
export function countAsIncome(state: AppState, op: RealOp): AppState {
  const key = merchantKey(op.label);
  // Wins over what was chosen before for the money received from that payee.
  const rules = { ...(state.merchantRules ?? {}) };
  delete rules[`${key}+`];
  return { ...state,
    realOps: (state.realOps ?? []).map((o) => (o.amount > 0 && o.category === TRANSFER && merchantKey(o.label) === key ? { ...o, category: INCOME } : o)),
    merchantRules: { ...rules, [key]: INCOME } };
}
