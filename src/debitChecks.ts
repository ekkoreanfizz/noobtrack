import type { AppState, RealOp } from '@/types';
import { merchantKey, TRANSFER, INCOME, UNSORTED } from '@/statementImport';
import { cents, daysBetween, isDebit, TAXES, unusualJump } from '@/subscriptions';

/**
 * Payments of the latest statements that deserve a second look. Rules only, worked out on the user's
 * computer: the app says why a line stands out, never that it is a fraud.
 */
export type CheckKind = 'double' | 'unknown' | 'high' | 'big';
export interface DebitCheck {
  id: string;
  kind: CheckKind;
  /** Payee, as grouped in the statements. */
  key: string;
  label: string;
  /** The payments concerned, oldest first (several for `double`). */
  ops: RealOp[];
  /** `high`: the highest amount this payee had taken before. */
  usual?: number;
}

/** Only the latest statements: about the last two months imported. */
const RECENT = 62;
/** Days between two identical payments: a debit can come back the week after, a card payment the day after. */
const DOUBLE_DEBIT = 10, DOUBLE_CARD = 2;
/** Days of earlier statements needed before calling a payee unknown. */
const HISTORY = 60;
const ORDER: CheckKind[] = ['double', 'unknown', 'high', 'big'];

/** Same amount taken 2 or 3 times in a few days. More often, or already seen before = a habit (bus tickets, two contracts at the same price). */
function doubles(list: RealOp[], credits: RealOp[]): RealOp[][] {
  const byAmount = new Map<number, RealOp[]>();
  for (const o of list) byAmount.set(cents(o), [...(byAmount.get(cents(o)) ?? []), o]);
  const out: RealOp[][] = [];
  for (const [amount, same] of byAmount) {
    const debit = same.every(isDebit);
    if (!debit && amount < 1000) continue; // two coffees or two tickets
    const groups: RealOp[][] = [];
    for (const o of same) {
      const g = groups[groups.length - 1];
      if (g && daysBetween(g[g.length - 1].date, o.date) <= (debit ? DOUBLE_DEBIT : DOUBLE_CARD)) g.push(o); else groups.push([o]);
    }
    const first = groups.find((g) => g.length > 1);
    if (!first || first.length > 3) continue;
    // Paid back since: nothing left to check.
    if (credits.some((c) => -cents(c) === amount && c.date >= first[0].date)) continue;
    out.push(first);
  }
  return out;
}

/** Everything that stands out in the latest statements, one line per payment, what matters most first. */
export function findDebitChecks(all: RealOp[]): DebitCheck[] {
  if (!all.length) return [];
  const dates = all.map((o) => o.date).sort();
  const start = dates[0], end = dates[dates.length - 1];
  const recent = (o: RealOp) => daysBetween(o.date, end) <= RECENT;
  const paid = all.filter((o) => o.amount < 0 && o.category !== TRANSFER && o.category !== INCOME).sort((a, b) => a.date.localeCompare(b.date));
  const groups = new Map<string, RealOp[]>(), credits = new Map<string, RealOp[]>();
  for (const o of paid) { const k = merchantKey(o.label); if (k) groups.set(k, [...(groups.get(k) ?? []), o]); }
  for (const o of all) if (o.amount > 0) { const k = merchantKey(o.label); credits.set(k, [...(credits.get(k) ?? []), o]); }

  const out: DebitCheck[] = [];
  for (const [key, list] of groups) {
    const told = new Set<string>();
    const add = (kind: CheckKind, ops: RealOp[], id: string, usual?: number) => {
      ops.forEach((o) => told.add(o.id));
      out.push({ id, kind, key, label: ops[0].label, ops, ...(usual ? { usual } : {}) });
    };
    for (const g of doubles(list, credits.get(key) ?? [])) {
      const last = g[g.length - 1];
      if (recent(last)) add('double', g, `double:${key}:${cents(last)}:${last.date}`);
    }
    list.forEach((o, i) => {
      if (told.has(o.id) || !recent(o) || TAXES.has(o.category)) return;
      if (i === 0) {
        if (daysBetween(start, o.date) < HISTORY) return;
        if (isDebit(o)) { if (list.length === 1) add('unknown', [o], `unknown:${key}`); return; }
        // Never seen before, and the largest payment of the three months before it.
        const before = paid.filter((x) => x !== o && !isDebit(x) && x.date <= o.date && daysBetween(x.date, o.date) <= 92);
        if (o.category === UNSORTED && cents(o) >= 10_000 && before.length >= 10 && before.every((x) => cents(x) < cents(o))) add('big', [o], `big:${key}:${o.date}`);
        return;
      }
      const top = unusualJump(list, o);
      if (top !== null) add('high', [o], `high:${key}:${o.date}:${cents(o)}`, top / 100);
    });
  }
  const size = (c: DebitCheck) => cents(c.ops[0]);
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || size(b) - size(a));
}

/** What is left to check, and what the user already called normal. */
export function reviewDebits(state: Pick<AppState, 'realOps' | 'debitsSeen' | 'subscriptionMarks' | 'subscriptionSeen'>): { checks: DebitCheck[]; hidden: DebitCheck[] } {
  const seen = new Set(state.debitsSeen ?? []), read = new Set(state.subscriptionSeen ?? []);
  const checks: DebitCheck[] = [], hidden: DebitCheck[] = [];
  for (const c of findDebitChecks(state.realOps ?? [])) {
    if (seen.has(c.id)) hidden.push(c);
    // A new debit already read or sorted in « Abonnements » is known.
    else if (c.kind !== 'unknown' || !(read.has(`new:${c.key}`) || state.subscriptionMarks?.[c.key])) checks.push(c);
  }
  return { checks, hidden };
}

const TIMES = ['', '', 'deux', 'trois'];
export const checkTitle = ({ kind, label, ops }: DebitCheck): string => (
  kind === 'double' ? `${label} : ${TIMES[ops.length]} fois le même montant` : kind === 'unknown' ? `${label} : premier prélèvement`
    : kind === 'high' ? `${label} : montant inhabituel` : `${label} : gros paiement, jamais vu avant`
);
