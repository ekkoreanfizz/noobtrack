import type { AppState, Snapshot } from '@/types';
import { investGain, postOf, POSTS, type PostKey } from '@/netWorthPeriod';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { dividendEur } from '@/returnRate';
import { getMonthData, incomeForMonth, loanExpenses, rentIncomes } from '@/budgetPlan';
import { realMonth } from '@/budgetReal';
import { loanSchedule } from '@/realEstate';
import { TRANSFER, INCOME } from '@/statementImport';
import { isoLocal } from '@/format';
import { employeeOut } from '@/employee';

export interface BilanPart { label: string; value: number; /** Typed into the app: neither won nor lost. */ typed?: boolean }
export interface Bilan {
  from: string; to: string;
  /** Net worth at the start (the day before `from`) and at the end; null without any record. */
  startNet: number | null; endNet: number | null; change: number | null;
  /** The history starts after `from`: the change only covers part of the period. */
  partialFrom: string | null;
  parts: BilanPart[];
  deposits: number; markets: number | null; dividends: number; fees: number; loanPrincipal: number;
  /** Money put aside, over the days the app has been followed; `income` of the same months gives the rate. */
  saved: number; /** The part of `saved` of the months followed (`savedFrom`). */ savedSince: number; income: number; spent: number; spentPlanned: number; spentFromStatements: boolean; savingRate: number | null;
  /** What is left of the budget, as on the Budget page: income − expenses − money put aside (paid in with a statement, else planned). */
  left: number; budgetSaved: number;
  /** Part of `saved` that is loan capital repaid. */
  savedLoans: number;
  /** First day counted in `saved` and the rate, when later than the start of the period. */
  savedFrom: string | null;
  /** Months of the period whose expenses come from imported statements, out of how many. */
  statementMonths: number; budgetMonths: number;
  /** Each post at the start and at the end (posts at 0 on both days left out). */
  posts: { key: PostKey; label: string; start: number; end: number }[];
  topSpend: [string, number][];
  /** Every category of the expenses, the biggest first; a category more refunded than spent is negative. They add up to `spent`. */
  spend: [string, number][];
  /** Year view: net worth change month by month (null when not recorded). */
  months?: { ym: string; change: number | null }[];
}

const dayBefore = (iso: string) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };
const dayAfter = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
const inPeriod = (iso: string, from: string, to: string) => iso >= from && iso <= to;

/** The record of a day, or the last one before it. */
function snapAt(snaps: NetWorthSnapshot[], iso: string): NetWorthSnapshot | null {
  let best: NetWorthSnapshot | null = null;
  for (const s of snaps) if (s.date <= iso && (!best || s.date > best.date)) best = s;
  return best;
}

/**
 * The bilan of a period (a month, or a year of the state): where the change of net worth comes from
 * (money put in, markets, dividends, loan repaid, the rest), and the budget of the period.
 */
export function computeBilan(state: AppState, snaps: NetWorthSnapshot[], year: number, month: number | null, today = new Date(), pf?: Snapshot[]): Bilan {
  const from = `${year}-${String((month ?? 0) + 1).padStart(2, '0')}-01`;
  const endOfPeriod = month === null ? `${year}-12-31` : lastDay(year, month);
  const todayIso = isoLocal(today);
  const to = endOfPeriod < todayIso ? endOfPeriod : todayIso;

  let a = snapAt(snaps, dayBefore(from));
  let partialFrom: string | null = null;
  if (!a) {
    const first = [...snaps].filter((s) => inPeriod(s.date, from, to)).sort((x, y) => x.date.localeCompare(y.date))[0];
    if (first) { a = first; partialFrom = first.date; }
  }
  const b = snapAt(snaps, to);
  // With a single day of history there is nothing to compare yet (it would show money put in as a market drop).
  const has = !!a && !!b && (b.date > a.date || (!partialFrom && b.date >= a.date));
  // The first record already holds what was put in that day: count the flows from the next day.
  const start = partialFrom ? dayAfter(partialFrom) : from;
  const change = has ? b!.total - a!.total : null;

  // Money put into the investment accounts (withdrawals count negative), in euros.
  const deposits = state.brokerOrders
    .filter((o) => (o.ticker === 'DEPOT' || o.ticker === 'DCA') && inPeriod(o.date, start, to))
    .reduce((s, o) => s + (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price, 0);
  const savingsMoves = (state.savingsDeposits ?? []).filter((d) => inPeriod(d.date, start, to));
  const savingsIn = savingsMoves.filter((d) => !d.interest).reduce((s, d) => s + d.amount, 0);
  // Noted afterwards: the balance already had them, so they don't explain a change of the net worth.
  const savingsMoved = savingsMoves.filter((d) => !d.interest && !d.inBalance).reduce((s, d) => s + d.amount, 0);
  const interest = savingsMoves.filter((d) => d.interest && !d.inBalance).reduce((s, d) => s + d.amount, 0);
  const dividends = (state.dividends ?? []).filter((d) => inPeriod(d.date, start, to)).reduce((s, d) => s + dividendEur(d, state.brokerEnvelopes), 0);
  const fees = state.brokerOrders.filter((o) => !o.initial && inPeriod(o.date, from, to)).reduce((s, o) => s + (o.fees || 0), 0);
  const ymFrom = start.slice(0, 7), ymTo = to.slice(0, 7);
  let loanPrincipal = 0;
  for (const asset of state.realEstateAssets) for (const r of loanSchedule(asset) ?? []) if (r.month >= ymFrom && r.month <= ymTo) loanPrincipal += r.principal;
  // Markets: the change of the investment accounts that is neither money put in nor dividends.
  // With the portfolio's own history (value and money put in), lines typed into the app don't count as a gain.
  const gain = has && pf?.length ? investGain(state, pf, a!.date, b!.date) : null;
  const markets = !has ? null : gain !== null ? gain - dividends : b!.investments - a!.investments - deposits - dividends;

  const parts: BilanPart[] = [];
  if (change !== null) {
    const post = (k: PostKey) => postOf(b!, k) - postOf(a!, k);
    const moved = deposits + savingsMoved;
    parts.push({ label: moved < 0 ? 'Retraits de tes comptes' : 'Versements sur tes comptes', value: moved });
    parts.push({ label: markets! >= 0 ? 'Hausse des marchés' : 'Baisse des marchés', value: markets! });
    if (dividends) parts.push({ label: 'Dividendes', value: dividends });
    if (interest) parts.push({ label: 'Intérêts des livrets', value: interest });
    // The property post is net of the loan: what the repayments don't explain is a new estimate of the properties.
    // A history that starts mid-month may already hold that month's repayment.
    const property = post('realEstate');
    const repaid = partialFrom ? Math.max(0, Math.min(loanPrincipal, property)) : property ? loanPrincipal : 0;
    if (repaid) parts.push({ label: 'Crédit remboursé (capital)', value: repaid });
    // Costs added to the capital when a loan changed: the debt went up, the properties did not go down.
    const feesAdded = property ? state.realEstateAssets.flatMap((x) => x.pastLoans ?? []).filter((c) => c.feesInLoan && c.until >= ymFrom && c.until <= ymTo).reduce((s, c) => s + c.fees, 0) : 0;
    if (feesAdded > 0.5) parts.push({ label: 'Frais ajoutés à ton prêt', value: -feesAdded });
    const estimate = property - repaid + feesAdded;
    if (Math.abs(estimate) > 0.5) parts.push({ label: 'Valeur de tes biens immobiliers', value: estimate });
    if (Math.abs(post('employeeSavings')) > 0.5) parts.push({ label: 'Épargne salariale', value: post('employeeSavings') });
    if (Math.abs(post('valuables')) > 0.5) parts.push({ label: 'Objets de valeur', value: post('valuables') });
    if (Math.abs(post('loans')) > 0.5) parts.push({ label: post('loans') > 0 ? 'Autres crédits remboursés' : 'Autres crédits', value: post('loans') });
    const rest = change - parts.reduce((s, p) => s + p.value, 0);
    if (Math.abs(rest) > 0.5) parts.push({ label: 'Saisies et corrections dans l’appli', value: rest, typed: true });
  }

  // Budget of the period (months of this year's budget).
  const months = month === null ? Array.from({ length: 12 }, (_, m) => m).filter((m) => `${year}-${String(m + 1).padStart(2, '0')}` <= todayIso.slice(0, 7)) : [month];
  let income = 0, spentPlanned = 0, spent = 0, statementMonths = 0;
  let budgetSaved = 0;
  // As on the Budget page: the income of the statement when it holds one, else what was planned, rents of Immobilier included.
  const real = new Map(months.map((m) => [m, realMonth(state, year, m, today)]));
  const incomeOf = (m: number) => { const r = real.get(m); return r && r.income > 0 ? r.income : [...rentIncomes(state), ...(getMonthData(state, m).incomeSources ?? [])].reduce((s, i) => s + incomeForMonth(i, m), 0); };
  const ops = (state.realOps ?? []).filter((o) => inPeriod(o.date, from, to) && o.category !== TRANSFER && o.category !== INCOME);
  const byCat = new Map<string, number>();
  const add = (cat: string, v: number) => { spent += v; byCat.set(cat, (byCat.get(cat) ?? 0) + v); };
  // The property loans are fixed expenses of the budget too (taken from Immobilier, as on the Budget page).
  for (const m of months) {
    const md = getMonthData(state, m);
    income += incomeOf(m);
    const planned = [...(md.budgetExpenses ?? []), ...loanExpenses(state, `${year}-${String(m + 1).padStart(2, '0')}`)];
    spentPlanned += planned.reduce((s, e) => s + (e.amount || 0), 0);
    // Month by month: the statement if there is one, else what was planned (a year with one statement is not one month of expenses).
    const mine = ops.filter((o) => o.date.startsWith(`${year}-${String(m + 1).padStart(2, '0')}`));
    // Refunds count back, as on the Budget page.
    if (mine.some((o) => o.amount < 0)) { statementMonths++; for (const o of mine) add(o.category, -o.amount); budgetSaved += real.get(m)?.saved ?? 0; }
    else { for (const e of planned) add(e.category, e.amount || 0); budgetSaved += (md.budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0); }
  }
  const spentFromStatements = statementMonths > 0;
  const spend = [...byCat].filter(([, v]) => Math.abs(v) > 0.005).sort((x, y) => y[1] - x[1]), topSpend = spend.filter(([, v]) => v > 0.5).slice(0, 3);

  // Money put aside since the start of the period, as on the Épargne page; its share of the income: over the months the app knows only.
  const firstDay = snaps.reduce<string | null>((m, s) => (m === null || s.date < m ? s.date : m), null);
  const savedStart = firstDay && firstDay.slice(0, 7) > from.slice(0, 7) && firstDay <= to ? `${firstDay.slice(0, 7)}-01` : from;
  const put = (d1: string) => ({
    broker: state.brokerOrders.filter((o) => (o.ticker === 'DEPOT' || o.ticker === 'DCA') && !o.owned && inPeriod(o.date, d1, to)).reduce((s, o) => s + (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price, 0),
    savings: (state.savingsDeposits ?? []).filter((d) => !d.interest && !d.owned && inPeriod(d.date, d1, to)).reduce((s, d) => s + d.amount, 0),
    employee: employeeOut(state, (d) => inPeriod(d, d1, to)),
    loans: state.realEstateAssets.flatMap((x) => loanSchedule(x) ?? []).filter((r) => r.month >= d1.slice(0, 7) && r.month <= ymTo).reduce((s, r) => s + r.principal, 0),
  });
  // Net of all the accounts: money moved from one to another (a PEA emptied into a livret) is not money put aside.
  const p = put(from), total = (x: typeof p) => Math.max(0, x.broker + x.savings - x.employee) + x.loans;
  const saved = total(p);
  const savedIncome = months.filter((m) => `${year}-${String(m + 1).padStart(2, '0')}` >= savedStart.slice(0, 7)).reduce((s, m) => s + incomeOf(m), 0);
  const savedSince = total(put(savedStart)), savingRate = savedIncome > 0 ? savedSince / savedIncome : null;
  const posts = has ? POSTS.map(({ key, label }) => ({ key, label, start: postOf(a!, key), end: postOf(b!, key) })).filter((x) => Math.abs(x.start) > 0.5 || Math.abs(x.end) > 0.5) : [];

  const out: Bilan = { from, to, startNet: a?.total ?? null, endNet: b?.total ?? null, change, partialFrom, parts, deposits: deposits + savingsIn, markets, dividends, fees, loanPrincipal, saved, savedSince, savedLoans: p.loans, left: income - spent - budgetSaved, budgetSaved, income, spent, spentPlanned, spentFromStatements, savingRate, topSpend, spend, savedFrom: savedStart === from ? null : savedStart, statementMonths, budgetMonths: months.length, posts };
  if (month === null) {
    out.months = Array.from({ length: 12 }, (_, m) => {
      const ym = `${year}-${String(m + 1).padStart(2, '0')}`;
      if (ym > todayIso.slice(0, 7)) return { ym, change: null };
      const s0 = snapAt(snaps, dayBefore(`${ym}-01`)), s1 = snapAt(snaps, lastDay(year, m) < todayIso ? lastDay(year, m) : todayIso);
      return { ym, change: s0 && s1 && s1.date > s0.date ? s1.total - s0.total : null };
    });
  }
  return out;
}
