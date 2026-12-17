import type { AppState, Snapshot } from '@/types';
import { investGain } from '@/netWorthPeriod';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { getMonthData, incomeForMonth, loanExpenses } from '@/budgetPlan';
import { loanSchedule } from '@/realEstate';
import { TRANSFER, INCOME } from '@/statementImport';

export interface BilanPart { label: string; value: number }
export interface Bilan {
  from: string; to: string;
  /** Net worth at the start (the day before `from`) and at the end; null without any record. */
  startNet: number | null; endNet: number | null; change: number | null;
  /** The history starts after `from`: the change only covers part of the period. */
  partialFrom: string | null;
  parts: BilanPart[];
  deposits: number; markets: number | null; dividends: number; fees: number; loanPrincipal: number;
  saved: number; income: number; spent: number; spentPlanned: number; spentFromStatements: boolean; savingRate: number | null;
  topSpend: [string, number][];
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
  const todayIso = today.toISOString().slice(0, 10);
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
  const savingsIn = (state.savingsDeposits ?? []).filter((d) => !d.interest && inPeriod(d.date, start, to)).reduce((s, d) => s + d.amount, 0);
  const dividends = (state.dividends ?? []).filter((d) => inPeriod(d.date, start, to)).reduce((s, d) => s + d.amount, 0);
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
    parts.push({ label: 'Versements sur tes comptes', value: deposits + savingsIn });
    parts.push({ label: markets! >= 0 ? 'Hausse des marchés' : 'Baisse des marchés', value: markets! });
    if (dividends) parts.push({ label: 'Dividendes', value: dividends });
    if (loanPrincipal) parts.push({ label: 'Crédit remboursé (capital)', value: loanPrincipal });
    const known = parts.reduce((s, p) => s + p.value, 0);
    parts.push({ label: 'Autres (intérêts des livrets, estimation des biens, épargne salariale…)', value: change - known });
  }

  // Budget of the period (months of this year's budget).
  const months = month === null ? Array.from({ length: 12 }, (_, m) => m).filter((m) => `${year}-${String(m + 1).padStart(2, '0')}` <= todayIso.slice(0, 7)) : [month];
  let income = 0, spentPlanned = 0;
  // The property loans are fixed expenses of the budget too (taken from Immobilier, as on the Budget page).
  const loans = loanExpenses(state);
  for (const m of months) {
    const md = getMonthData(state, m);
    income += (md.incomeSources ?? []).reduce((s, i) => s + incomeForMonth(i, m), 0);
    spentPlanned += (md.budgetExpenses ?? []).reduce((s, e) => s + (e.amount || 0), 0) + loans.reduce((s, e) => s + e.amount, 0);
  }
  const ops = (state.realOps ?? []).filter((o) => inPeriod(o.date, from, to) && o.amount < 0 && o.category !== TRANSFER && o.category !== INCOME);
  const spentFromStatements = ops.length > 0;
  const byCat = new Map<string, number>();
  if (spentFromStatements) for (const o of ops) byCat.set(o.category, (byCat.get(o.category) ?? 0) - o.amount);
  else for (const m of months) for (const e of [...(getMonthData(state, m).budgetExpenses ?? []), ...loans]) byCat.set(e.category, (byCat.get(e.category) ?? 0) + (e.amount || 0));
  const spent = spentFromStatements ? [...byCat.values()].reduce((s, v) => s + v, 0) : spentPlanned;
  const topSpend = [...byCat].sort((x, y) => y[1] - x[1]).slice(0, 3);
  const saved = Math.max(0, deposits) + Math.max(0, savingsIn) + loanPrincipal;
  const savingRate = income > 0 ? saved / income : null;

  const out: Bilan = { from, to, startNet: a?.total ?? null, endNet: b?.total ?? null, change, partialFrom, parts, deposits: deposits + savingsIn, markets, dividends, fees, loanPrincipal, saved, income, spent, spentPlanned, spentFromStatements, savingRate, topSpend };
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
