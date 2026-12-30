import type { AppState, RealOp } from '@/types';
import { merchantKey, TRANSFER, INCOME } from '@/statementImport';

/**
 * Payments that come back in the imported statements (every 1, 2, 3, 6 or 12 months), and what deserves
 * a look. Rules only, worked out on the user's computer: nothing is guessed from the merchant's name.
 */
export interface Subscription {
  /** Payee; with the amount when the same payee takes several payments a month. */
  key: string;
  label: string;
  category: string;
  /** Months between two payments; null = a single payment so far, pace not known yet. */
  every: number | null;
  /** Payments of the current run, oldest first. */
  ops: RealOp[];
  /** Last amount paid. */
  amount: number;
  /** 0 while the pace is unknown. */
  yearly: number;
  /** Last change of amount in the run. */
  changed?: { date: string; from: number; to: number; steady: boolean };
  /** Expected date of the next payment (AAAA-MM-JJ). */
  next?: string;
  /** The expected payment is missing from statements that cover its date. */
  stopped: boolean;
  /** First payment ever seen from this payee, in the latest statements. */
  fresh: boolean;
}

export type SubscriptionMark = { status: 'cancel' | 'not'; on: string };
export type AlertKind = 'cancel' | 'price' | 'new' | 'next';
export interface SubscriptionAlert { id: string; kind: AlertKind; sub: Subscription; /** Days before the next payment (`next`). */ days?: number; since?: string }

const PERIODS: [months: number, slack: number][] = [[1, 7], [2, 9], [3, 10], [6, 12], [12, 15]];
/** Contracts: their amount may vary a little and two payments are enough to believe a slow pace. */
const CONTRACTS = new Set(['Abonnements', 'Internet/Tél', 'Assurances', 'Énergie', 'Transport (abonnement)']);
/** Shops where one goes often: a similar amount two months in a row means nothing. */
const EVERYDAY = new Set(['Courses', 'Alimentation', 'Restaurants', 'Carburant', 'Shopping', 'Santé']);
export const TAXES = new Set(['Impôts', 'Cotisations']);

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last), 12)).toISOString().slice(0, 10);
}
export const cents = (o: RealOp) => Math.round(-o.amount * 100);
export const isDebit = (o: RealOp) => /^PRLV\b/i.test(o.raw.trim());

/** An amount far above what this payee took over the 12 months before: at least the double and 30 € more, after 4 payments.
 *  Gives the highest amount seen before, in cents. Told by « Prélèvements à vérifier » (debitChecks.ts), not as a price rise. */
export function unusualJump(list: RealOp[], o: RealOp): number | null {
  const before = list.filter((x) => x.date < o.date && daysBetween(x.date, o.date) <= 366);
  const top = Math.max(0, ...before.map(cents));
  return before.length >= 4 && cents(o) >= 2 * top && cents(o) - top >= 3000 ? top : null;
}

/** Longest run of payments, ending with the last one, spaced by `every` months. Months without a statement are forgiven. */
function runOf(ops: RealOp[], every: number, slack: number, covered: Set<string>): RealOp[] {
  let i = ops.length - 1, exact = false;
  for (; i > 0; i--) {
    const from = ops[i - 1].date, to = ops[i].date;
    let n = 1;
    while (daysBetween(addMonths(from, every * n), to) > slack && !covered.has(addMonths(from, every * n).slice(0, 7))) n++;
    if (Math.abs(daysBetween(addMonths(from, every * n), to)) > slack) break;
    if (n === 1) exact = true;
    if (!amountFollows(ops, i)) break;
  }
  return exact ? ops.slice(i) : [];
}

/** Amount close to the previous one (35 %), or a bigger jump after a steady price. */
function amountFollows(ops: RealOp[], i: number): boolean {
  const a = cents(ops[i - 1]), b = cents(ops[i]);
  if (Math.abs(b - a) <= a * 0.35) return true;
  return i >= 2 && cents(ops[i - 2]) === a && b <= a * 4 && b >= a / 4;
}

function believable(run: RealOp[], every: number): boolean {
  if (run.length < 2) return false;
  const last = run[run.length - 1];
  if (run.every(isDebit) || CONTRACTS.has(last.category)) return true;
  const same = run.filter((o, i) => i > 0 && cents(o) === cents(run[i - 1])).length;
  if (EVERYDAY.has(last.category)) return run.length >= 3 && same === run.length - 1;
  return same >= (run.length - 1) / 2 && (every === 1 || run.length >= 3);
}

function build(key: string, ops: RealOp[], covered: Set<string>, end: string): Subscription | null {
  for (const [every, slack] of PERIODS) {
    const run = runOf(ops, every, slack, covered);
    if (!believable(run, every)) continue;
    const last = run[run.length - 1];
    const amount = cents(last) / 100;
    let changed: Subscription['changed'];
    for (let i = run.length - 1; i > 0; i--) {
      const from = cents(run[i - 1]), to = cents(run[i]);
      if (from === to) continue;
      changed = { date: run[i].date, from: from / 100, to: to / 100, steady: every >= 6 || (i >= 2 && cents(run[i - 2]) === from) };
      break;
    }
    const next = addMonths(last.date, every);
    return {
      key, label: last.label, category: last.category, every, ops: run, amount, yearly: +((amount * 12) / every).toFixed(2), next,
      stopped: covered.has(next.slice(0, 7)) && daysBetween(next, end) > slack, fresh: false, ...(changed ? { changed } : {}),
    };
  }
  return null;
}

/** Every recurring payment (stopped ones included), then the new ones whose pace is not known yet. Most expensive first. */
export function findSubscriptions(ops: RealOp[]): Subscription[] {
  if (!ops.length) return [];
  const covered = new Set(ops.map((o) => o.date.slice(0, 7)));
  const dates = ops.map((o) => o.date).sort();
  const start = dates[0], end = dates[dates.length - 1];
  const groups = new Map<string, RealOp[]>();
  for (const o of ops) {
    // A loan ends by itself and has its own page: not a subscription.
    if (o.amount >= 0 || o.category === TRANSFER || o.category === INCOME || o.category === 'Crédits') continue;
    const k = merchantKey(o.label);
    if (k) groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  const out: Subscription[] = [];
  for (const [k, list] of groups) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const first = list[0], last = list[list.length - 1];
    const found: Subscription[] = [];
    const whole = build(k, list, covered, end);
    if (whole) found.push(whole);
    else {
      // Several payments a month to the same payee: one subscription per amount, to the cent, seen 3 times.
      const byAmount = new Map<number, RealOp[]>();
      for (const o of list) byAmount.set(cents(o), [...(byAmount.get(cents(o)) ?? []), o]);
      if (byAmount.size > 1 && !EVERYDAY.has(last.category)) {
        for (const [c, same] of byAmount) {
          const s = same.length >= 3 ? build(`${k}@${c}`, same, covered, end) : null;
          if (s && s.ops.length >= 3) found.push(s);
        }
      }
    }
    // New: nothing from this payee in at least two months of earlier statements.
    const recent = daysBetween(first.date, end) <= 45 && daysBetween(start, first.date) >= 60;
    if (recent) for (const s of found) s.fresh = true;
    if (recent && !found.length && list.length === 1 && !TAXES.has(first.category) && (isDebit(first) || CONTRACTS.has(first.category))) {
      found.push({ key: k, label: first.label, category: first.category, every: null, ops: list, amount: cents(first) / 100, yearly: 0, stopped: false, fresh: true });
    }
    out.push(...found);
  }
  return out.sort((a, b) => b.yearly - a.yearly || b.amount - a.amount);
}

export interface SubscriptionReview {
  active: Subscription[];
  /** Stopped less than a year before the last statement. */
  stopped: Subscription[];
  /** « Ce n'est pas un abonnement ». */
  hidden: Subscription[];
  alerts: SubscriptionAlert[];
  monthly: number;
  yearly: number;
}

/** The list, with the user's marks applied, and at most one alert per subscription. */
export function reviewSubscriptions(state: Pick<AppState, 'realOps' | 'subscriptionMarks' | 'subscriptionSeen'>, today = new Date()): SubscriptionReview {
  const ops = state.realOps ?? [];
  const marks = state.subscriptionMarks ?? {};
  const seen = new Set(state.subscriptionSeen ?? []);
  const end = ops.reduce((m, o) => (o.date > m ? o.date : m), '');
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const all = findSubscriptions(ops);
  const hidden = all.filter((s) => marks[s.key]?.status === 'not');
  const shown = all.filter((s) => marks[s.key]?.status !== 'not');
  const active = shown.filter((s) => !s.stopped);
  const alerts: SubscriptionAlert[] = [];
  for (const sub of active) {
    const last = sub.ops[sub.ops.length - 1].date;
    const mark = marks[sub.key];
    if (mark) { // to cancel: only a payment after that day matters
      if (last > mark.on) alerts.push({ id: `cancel:${sub.key}:${last}`, kind: 'cancel', sub, since: mark.on });
      continue;
    }
    const days = sub.next ? daysBetween(now, sub.next) : -1;
    const options: (SubscriptionAlert | false | undefined)[] = [
      sub.changed && sub.changed.steady && sub.changed.to > sub.changed.from && daysBetween(sub.changed.date, end) <= 62
        && !sub.ops.some((o) => o.date === sub.changed!.date && unusualJump(sub.ops, o) !== null)
        && { id: `price:${sub.key}:${sub.changed.date}`, kind: 'price', sub },
      // A single debit from an unknown payee: told by « Prélèvements à vérifier » (debitChecks.ts).
      sub.fresh && !(sub.every === null && isDebit(sub.ops[0])) && { id: `new:${sub.key}`, kind: 'new', sub },
      (sub.every ?? 0) >= 6 && days >= 0 && days <= 30 && { id: `next:${sub.key}:${sub.next}`, kind: 'next', sub, days },
    ];
    const a = options.find((x): x is SubscriptionAlert => !!x && !seen.has(x.id));
    if (a) alerts.push(a);
  }
  const order: AlertKind[] = ['cancel', 'price', 'new', 'next'];
  alerts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const yearly = active.reduce((t, s) => t + s.yearly, 0);
  return {
    active, hidden, alerts, yearly, monthly: yearly / 12,
    stopped: shown.filter((s) => s.stopped && daysBetween(s.ops[s.ops.length - 1].date, end) <= 365 + 31),
  };
}

export const alertTitle = ({ kind, sub }: SubscriptionAlert): string => (
  kind === 'cancel' ? `${sub.label} est encore prélevé` : kind === 'price' ? `${sub.label} a augmenté` : kind === 'new' ? `Nouveau : ${sub.label}` : `${sub.label} revient bientôt`
);
