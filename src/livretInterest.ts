import EMBEDDED from '@/data/taux.json';
import { appliedRates, type Rates } from '@/rates';
import type { SavingsAccount, SavingsDeposit } from '@/types';

/**
 * Interest of a finished year on a Livret A, LDDS or LEP, as the bank counts it (service-public.gouv.fr F2365, F2367, F2368):
 * 24 fortnights, a deposit earns from the next one (the 16th or the 1st), a withdrawal stops earning from the start of its own,
 * interest is added on 31 December, even above the ceiling, and then earns too.
 * Other accounts are left out: taxed (CEL, PEL) or rate set by the bank (Livret Jeune and others), so nothing exact can be said.
 */
const COVERED = ['livretA', 'ldds', 'lep'];
export const interestCovered = (a: SavingsAccount) => !!a.presetKey && COVERED.includes(a.presetKey);

/** Part of a balance that earns interest: all of it on a Livret A, LDDS or LEP (only interest can take them above the ceiling). */
export const earningBalance = (a: SavingsAccount, balance: number) => (a.ceiling > 0 && !interestCovered(a) ? Math.min(balance, a.ceiling) : balance);

type Step = [string, number];
/** Rate changes, oldest first: the ones shipped, those of the applied file, and its current rate (a file applied before has no history). */
export function rateSteps(key: string, rates: Rates = appliedRates()): Step[] {
  const of = (r: Rates) => ((r.livrets as unknown as { history?: Record<string, Step[]> }).history?.[key] ?? []);
  const now = (rates.livrets as unknown as Record<string, { rate: number; since?: string } | undefined>)[key];
  const all = new Map<string, number>([...of(EMBEDDED), ...of(rates), ...(now?.since ? [[now.since, now.rate] as Step] : [])]);
  return [...all].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Year whose interest a noted « Intérêts » move is: paid on 31 December, often typed in the next weeks. Null at another time of the year. */
function yearOfInterest(d: SavingsDeposit): number | null {
  const y = Number(d.date.slice(0, 4)), m = Number(d.date.slice(5, 7));
  return !d.interest ? null : m === 12 ? y : m <= 3 ? y - 1 : null;
}
export const notedInterest = (accountId: string, deposits: SavingsDeposit[], year: number) =>
  deposits.find((d) => d.accountId === accountId && yearOfInterest(d) === year);

export interface YearInterest { amount: number; start: number; paid: number; withdrawn: number }

/**
 * Interest of `year` on a livret, from today's balance and the noted moves. `included`: the balance typed already holds this interest.
 * Null when it can't be right: account not covered, a rate missing, or moves that would take the balance below zero (some are missing).
 */
export function interestOfYear(a: SavingsAccount, deposits: SavingsDeposit[], year: number, included = false, steps = a.presetKey ? rateSteps(a.presetKey) : []): YearInterest | null {
  const first = `${year}-01-01`;
  if (!interestCovered(a) || !steps.length || steps[0][0] > first) return null;
  const own = deposits.filter((d) => d.accountId === a.id);
  const before = (d: SavingsDeposit) => d.date < first || yearOfInterest(d) === year - 1;
  const start0 = a.balance - own.filter((d) => !before(d)).reduce((s, d) => s + d.amount, 0);
  const moves = own.filter((d) => !before(d) && d.date.startsWith(String(year)) && yearOfInterest(d) !== year);
  const run = (start: number) => {
    let sum = 0;
    for (let q = 0; q < 24; q++) {
      const day = `${year}-${String((q >> 1) + 1).padStart(2, '0')}-${q % 2 ? '16' : '01'}`;
      const capital = start + moves.filter((d) => {
        const at = (Number(d.date.slice(5, 7)) - 1) * 2 + (Number(d.date.slice(8, 10)) > 15 ? 1 : 0);
        return d.amount > 0 ? at < q : at <= q;
      }).reduce((s, d) => s + d.amount, 0);
      sum += (Math.max(0, capital) * steps.filter((s) => s[0] <= day).at(-1)![1]) / 2400;
    }
    return sum;
  };
  let start = start0, amount = run(start);
  if (included) for (let i = 0; i < 8; i++) { start = start0 - amount; amount = run(start); }
  let low = start, now = start;
  for (const d of [...moves].sort((x, y) => x.date.localeCompare(y.date) || y.amount - x.amount)) { now += d.amount; low = Math.min(low, now); }
  if (low < -0.005) return null;
  const sumOf = (sign: number) => moves.filter((d) => d.amount * sign > 0).reduce((s, d) => s + Math.abs(d.amount), 0);
  return { amount: Math.round(amount * 100) / 100, start: Math.round(start * 100) / 100, paid: sumOf(1), withdrawn: sumOf(-1) };
}

/** Year to note now: last year's, from 1 January to the end of March. */
export const interestYearToNote = (todayIso: string) => (Number(todayIso.slice(5, 7)) <= 3 ? Number(todayIso.slice(0, 4)) - 1 : null);
