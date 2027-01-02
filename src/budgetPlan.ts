import type { AppState, MultiYearState, BudgetExpense, BudgetSaving, IncomeKind, IncomeSource } from '@/types';
import { envFxRate } from '@/fx';
import { employeeOut } from '@/employee';

export type BudgetData = {
  incomeSources: IncomeSource[];
  budgetExpenses: BudgetExpense[];
  budgetSavings: BudgetSaving[];
};

/** A month's budget: its own figures if edited, otherwise the default budget. */
export function getMonthData(state: AppState, monthIdx: number): BudgetData {
  const md = state.budgetMonths?.[monthIdx];
  if (md) return md;
  return { incomeSources: state.incomeSources, budgetExpenses: state.budgetExpenses, budgetSavings: state.budgetSavings };
}

type Line = { id: string; name: string; amount: number };
const LISTS = ['incomeSources', 'budgetExpenses', 'budgetSavings'] as const;
type Plan = Pick<AppState, 'incomeSources' | 'budgetExpenses' | 'budgetSavings' | 'budgetMonths'>;

/**
 * The change from `before` to `after`, made to another budget. With `keepOwn`, an amount that was already different there stays.
 * Only the fields that changed are written: a new category does not bring the amount along.
 */
function replay(before: BudgetData, after: BudgetData, to: BudgetData, keepOwn: boolean): BudgetData {
  const list = <T extends Line>(b: T[], a: T[], t: T[]): T[] => {
    const was = new Map(b.map((x) => [x.id, x])), kept = new Set(a.map((x) => x.id));
    let out = t.filter((x) => kept.has(x.id) || !was.has(x.id));
    for (const line of a) {
      const old = was.get(line.id);
      if (old === line) continue;
      if (!out.some((x) => x.id === line.id)) { out = [...out, line]; continue; }
      const changed = [...new Set([...Object.keys(line), ...Object.keys(old ?? {})])].filter((k) => !old || old[k as keyof T] !== line[k as keyof T]) as (keyof T)[];
      out = out.map((x) => {
        if (x.id !== line.id) return x;
        const next = { ...x };
        for (const k of changed) if (!keepOwn || !old || x[k] === old[k]) next[k] = line[k];
        return next;
      });
    }
    return out;
  };
  return {
    incomeSources: list(before.incomeSources ?? [], after.incomeSources ?? [], to.incomeSources ?? []),
    budgetExpenses: list(before.budgetExpenses ?? [], after.budgetExpenses ?? [], to.budgetExpenses ?? []),
    budgetSavings: list(before.budgetSavings ?? [], after.budgetSavings ?? [], to.budgetSavings ?? []),
  };
}

/** A change made in `month` (-1: in a year before this one) that holds from then on: the budget type takes it, the months before keep what they had. */
export function applyFrom<T extends Plan>(state: T, month: number, before: BudgetData, after: BudgetData): T {
  const type: BudgetData = { incomeSources: state.incomeSources, budgetExpenses: state.budgetExpenses, budgetSavings: state.budgetSavings };
  const budgetMonths: AppState['budgetMonths'] = {};
  for (let m = 0; m < 12; m++) {
    const own = state.budgetMonths?.[m];
    if (m < month) budgetMonths[m] = own ?? type;
    else if (own) budgetMonths[m] = m === month ? after : replay(before, after, own, true);
  }
  return { ...state, ...replay(before, after, type, false), budgetMonths };
}

/**
 * Once, for budgets written before a change held for the next months: the lines typed in a month of last year only
 * (the last month with its own amounts) join this year's budget type. Nothing already there is changed, except an amount left at zero.
 */
export function carryOldBudget(multi: MultiYearState): MultiYearState {
  const year = multi.currentYear, cur = multi.years[year], last = multi.years[year - 1];
  if (!cur || cur.budgetCarried) return multi;
  const from = last && !last.budgetCarried ? Object.keys(last.budgetMonths ?? {}).map(Number).filter((m) => last.budgetMonths[m]).sort((a, b) => b - a)[0] : undefined;
  const own = from === undefined ? undefined : last.budgetMonths[from];
  const join = <T extends Line>(to: T[], lines: T[]): T[] => {
    const same = (a: T, b: T) => a.id === b.id || (!!plainName(a.name) && plainName(a.name) === plainName(b.name));
    return [...to.map((t) => { const l = t.amount ? undefined : lines.find((x) => same(x, t)); return l?.amount ? { ...t, amount: l.amount } : t; }), ...lines.filter((l) => l.amount > 0 && !to.some((t) => same(t, l)))];
  };
  const next: AppState = { ...cur, budgetCarried: true };
  if (own) for (const k of LISTS) (next[k] as Line[]) = join<Line>(cur[k] ?? [], own[k] ?? []);
  return { ...multi, years: { ...multi.years, [year]: next } };
}

/** Savings planned in the budget: whole year, and up to the current month included. */
export function plannedSavings(state: AppState, year: number, today = new Date()) {
  const perMonth = Array.from({ length: 12 }, (_, m) =>
    (getMonthData(state, m).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0));
  const lastMonth = year < today.getFullYear() ? 11 : year > today.getFullYear() ? -1 : today.getMonth();
  return {
    year: perMonth.reduce((a, b) => a + b, 0),
    toDate: perMonth.slice(0, lastMonth + 1).reduce((a, b) => a + b, 0),
    monthsElapsed: lastMonth + 1,
  };
}

/**
 * What went into an account during a month: deposits already made (Investissements:
 * apports and scheduled payments recorded; Épargne: deposits) and, for the current
 * month, scheduled payments still to come.
 */
export function savedInMonth(state: AppState, target: string | undefined, year: number, month: number, today = new Date()):
  { paid: number; scheduled: number; nextDate?: string; future: boolean } | null {
  if (!target) return null;
  const [kind, id] = target.split(':');
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const isThisMonth = today.getFullYear() === year && today.getMonth() === month;
  const future = year > today.getFullYear() || (year === today.getFullYear() && month > today.getMonth());
  if (kind === 'savings') {
    if (!state.savingsAccounts.some((a) => a.id === id)) return null;
    const paid = (state.savingsDeposits ?? []).filter((d) => d.accountId === id && !d.interest && !d.owned && d.date.startsWith(prefix) && d.amount > 0).reduce((s, d) => s + d.amount, 0);
    return { paid, scheduled: 0, future };
  }
  if (kind === 'broker') {
    if (!state.brokerEnvelopes.some((e) => e.id === id)) return null;
    // Deposits in euros (an order in dollars keeps its euro value in `price`).
    const paid = (state.brokerOrders ?? [])
      .filter((o) => o.envelopeId === id && (o.ticker === 'DEPOT' || o.ticker === 'DCA') && o.side !== 'sell' && !o.owned && !/^retrait/i.test(o.name) && o.date.startsWith(prefix))
      .reduce((s, o) => s + o.qty * o.price, 0);
    let scheduled = 0;
    let nextDate: string | undefined;
    if (isThisMonth || future) {
      for (const d of state.dcaSchedules ?? []) {
        if (d.envelopeId !== id || !d.active || d.frequency !== 'monthly') continue;
        const ran = d.lastRun?.startsWith(prefix);
        if (ran || (isThisMonth && d.dayOfMonth < today.getDate())) continue;
        const env = state.brokerEnvelopes.find((e) => e.id === id)!;
        const r = envFxRate(env);
        scheduled += env.currency === 'USD' && r > 0 ? d.amount / r : d.amount;
        const dd = `${String(d.dayOfMonth).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}`;
        nextDate = nextDate ?? dd;
      }
    }
    return { paid, scheduled, nextDate, future };
  }
  return null;
}

/** Money put into and taken out of all the accounts (livrets and investments; what came out of the employee plans too) during a month (AAAA-MM), in euros. */
export function accountMoves(state: Pick<AppState, 'savingsDeposits' | 'brokerOrders' | 'employeeMoves'>, ym: string): { put: number; out: number } {
  const moves = [
    ...(state.savingsDeposits ?? []).filter((d) => !d.interest && !d.owned && d.date.startsWith(ym)).map((d) => d.amount),
    ...(state.brokerOrders ?? []).filter((o) => (o.ticker === 'DEPOT' || o.ticker === 'DCA') && !o.initial && !o.owned && o.date.startsWith(ym))
      .map((o) => (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price),
  ];
  return { put: moves.filter((v) => v > 0).reduce((s, v) => s + v, 0), out: employeeOut(state, (d) => d.startsWith(ym)) - moves.filter((v) => v < 0).reduce((s, v) => s + v, 0) };
}

export const INCOME_KINDS: { id: IncomeKind; label: string }[] = [
  { id: 'salaire', label: 'Salaire' },
  { id: 'prime', label: 'Prime' },
  { id: 'loyer', label: 'Loyer' },
  { id: 'dividendes', label: 'Dividendes' },
  { id: 'pension', label: 'Pension / retraite' },
  { id: 'independant', label: 'Activité indépendante' },
  { id: 'aides', label: 'Aides / allocations' },
  { id: 'autre', label: 'Autre' },
];

/** The type chosen for an income, else the one its name gives ("Salaire", "Loyer T2"…). */
export function incomeKindOf(i: Pick<IncomeSource, 'kind' | 'name'>): IncomeKind | undefined {
  if (i.kind) return i.kind;
  const n = i.name.toLowerCase();
  if (/salaire|paie|traitement/.test(n)) return 'salaire';
  if (/prime|bonus|int[ée]ressement|participation|13e/.test(n)) return 'prime';
  if (/loyer|location/.test(n)) return 'loyer';
  if (/dividende/.test(n)) return 'dividendes';
  if (/retraite|pension/.test(n)) return 'pension';
  if (/caf|apl|allocation|aide|ch[oô]mage|france travail/.test(n)) return 'aides';
  if (/freelance|ind[ée]pendant|auto.?entrepr|micro/.test(n)) return 'independant';
  return undefined;
}

/** What an income brings in a given month (yearly: spread over 12 months, or all in its month). */
export function incomeForMonth(i: IncomeSource, month: number): number {
  const a = i.amount || 0;
  if (i.frequency !== 'yearly') return a;
  if (i.payMonth === undefined) return a / 12;
  return i.payMonth === month ? a : 0;
}

/** Yearly total of an income line. */
export const incomeForYear = (i: IncomeSource): number => (i.frequency === 'yearly' ? i.amount || 0 : (i.amount || 0) * 12);

export const RENT_PREFIX = 'rent-';
/** Rents received, taken from Immobilier (shown in the budget, edited there). */
export function rentIncomes(state: AppState): IncomeSource[] {
  return (state.realEstateAssets ?? [])
    .filter((a) => (a.monthlyRent || 0) > 0)
    .map((a) => ({ id: `${RENT_PREFIX}${a.id}`, name: `Loyer ${a.name}`, amount: a.monthlyRent, kind: 'loyer' as const }));
}

/** Salaries and bonuses of the year from the budget type (net paid, a hint for the tax page). */
export function yearlyPayFromBudget(state: AppState): number {
  return (state.incomeSources ?? []).filter((i) => { const k = incomeKindOf(i); return k === 'salaire' || k === 'prime'; }).reduce((s, i) => s + incomeForYear(i), 0);
}

/**
 * Links a planned saving to an account (or unlinks it) in the budget type and in every month that has
 * its own figures: a link is not an amount that changes from month to month. A month that follows the
 * budget type keeps following it (no month of its own is created).
 */
export function linkSaving(state: AppState, id: string, target: string | undefined, label?: string): AppState {
  const patch = (list: BudgetData['budgetSavings']) => list.map((s) => (s.id === id ? { ...s, target, ...(!s.name && label ? { name: label } : {}) } : s));
  const months: AppState['budgetMonths'] = {};
  for (const [k, md] of Object.entries(state.budgetMonths ?? {})) if (md) months[Number(k)] = { ...md, budgetSavings: patch(md.budgetSavings ?? []) };
  return { ...state, budgetSavings: patch(state.budgetSavings ?? []), budgetMonths: months };
}

export const LOAN_PREFIX = 'loan-';
/** Loans (monthly payment + insurance) from Immobilier and Crédits, as fixed expenses of the budget; for a month before a change of loan, what was paid then. */
export function loanExpenses(state: Pick<AppState, 'realEstateAssets' | 'loans'>, ym?: string): BudgetExpense[] {
  return [...(state.realEstateAssets ?? []), ...(state.loans ?? [])]
    .filter((a) => (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) > 0 && (a.remainingCredit || 0) > 0)
    .map((a) => ({ ...a, ...(ym ? a.pastLoans?.find((p) => ym <= p.until) : undefined) }))
    .map((a) => ({ id: `${LOAN_PREFIX}${a.id}`, name: /^(cr[ée]dit|pr[êe]t)\b/i.test(a.name) ? a.name : `Crédit ${a.name}`, category: 'Crédits', kind: 'fixe' as const, amount: (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) }));
}

const plainName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The only account whose name is the one of a savings line (accents and case aside), if there is exactly one. */
export function sameNameTarget<T extends { id: string; label: string }>(name: string, targets: T[]): T | null {
  const n = plainName(name);
  if (!n) return null;
  const hits = targets.filter((t) => plainName(t.label) === n);
  return hits.length === 1 ? hits[0] : null;
}

/** The account a savings line most likely means (« Virement Livret A » → Livret A): offered, never linked by itself. */
export function likelyTarget<T extends { id: string; label: string }>(name: string, targets: T[]): T | null {
  const words = (v: string) => plainName(v).split(' ').filter(Boolean), line = words(name);
  if (!line.length) return null;
  const score = (t: T) => { const w = words(t.label), same = w.filter((x) => line.includes(x)); return same.some((x) => x.length > 2) ? same.length / w.length : 0; };
  const rated = targets.map((t) => ({ t, s: score(t) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s);
  return rated.length && rated[0].s > (rated[1]?.s ?? 0) ? rated[0].t : null;
}
