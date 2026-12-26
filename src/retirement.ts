import type { AppState, RetirementPlan } from '@/types';
import { getMonthData } from '@/budgetPlan';
import { wealthTotals } from '@/wealth';

/** Page « Avenir », tab Retraite: a simple projection, everything in euros of today. */
export const RETIREMENT_DEFAULTS = { rate: 4, inflation: 2, drawYears: 25 };

export const SCENARIOS = [
  { key: 'low', field: 'rateLow', label: 'Prudent', color: '#BA7517' },
  { key: 'mid', field: 'rate', label: 'Moyen', color: '#378ADD' },
  { key: 'high', field: 'rateHigh', label: 'Favorable', color: '#1D9E75' },
] as const;
export type ScenarioKey = (typeof SCENARIOS)[number]['key'];
/** The assumptions shared by Retraite and Projection: three yearly returns (`rate` is the middle one) and the rise in prices. */
export function assumptions(state: Pick<AppState, 'retirement'>) {
  const p = state.retirement, rate = p?.rate ?? RETIREMENT_DEFAULTS.rate;
  return { rate, rates: { low: p?.rateLow ?? Math.max(0, rate - 2), mid: rate, high: p?.rateHigh ?? rate + 2 }, inflation: p?.inflation ?? RETIREMENT_DEFAULTS.inflation };
}
/** Yearly return once the rise in prices is taken out, in %. */
export const realRate = (ratePct: number, inflationPct: number) => ((1 + ratePct / 100) / (1 + inflationPct / 100) - 1) * 100;

export interface Retirement {
  years: number; age: number; leaveAge: number;
  pension: number; wanted: number;
  livrets: number; livretRate: number; invested: number; monthly: number; rate: number; inflation: number; drawYears: number;
  /** Savings on the day of leaving, and what they give each month over `drawYears`. */
  capital: number; fromSavings: number; total: number;
}

export const ageNow = (p: RetirementPlan | undefined, year: number) => (p?.age ? p.age + (year - (p.ageYear ?? year)) : undefined);
/** What is already put aside: savings accounts, investments and employee savings (not the home, nor the objects). */
export function savedSoFar(state: AppState) { const t = wealthTotals(state); return t.savingsTotal + t.investmentsTotal + t.employeeSavingsTotal; }
/** The savings accounts keep their own rate (the average of theirs, on what earns interest); the rest follows the scenario. */
export function savedParts(state: AppState) {
  const t = wealthTotals(state), livrets = t.savingsTotal;
  return { livrets, livretRate: livrets > 0 ? (t.savingsInterest / livrets) * 100 : 0, invested: t.investmentsTotal + t.employeeSavingsTotal };
}
export const plannedMonthly = (state: AppState, month: number) => (getMonthData(state, month).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0);

/**
 * `capital` grows at the yearly return less the rise in prices; the monthly payments follow the prices.
 * It is then spent in equal monthly amounts until it is empty.
 */
export function project(start: number, monthly: number, years: number, ratePct: number, inflationPct: number, drawYears: number) {
  const r = Math.pow(1 + realRate(ratePct, inflationPct) / 100, 1 / 12) - 1;
  const n = Math.max(0, Math.round(years * 12)), m = Math.max(1, Math.round(drawYears * 12));
  const grow = Math.pow(1 + r, n);
  const capital = start * grow + monthly * (Math.abs(r) < 1e-9 ? n : (grow - 1) / r);
  const fromSavings = Math.abs(r) < 1e-9 ? capital / m : (capital * r) / (1 - Math.pow(1 + r, -m));
  return { capital, fromSavings };
}

/** Null while the age, the leaving age or the pension is missing: nothing is made up. */
export function retirementOf(state: AppState, today = new Date(), scenario: ScenarioKey = 'mid'): Retirement | null {
  const p = state.retirement, age = ageNow(p, today.getFullYear());
  if (!p || !age || !p.leaveAge || p.pension === undefined || p.leaveAge < age) return null;
  const { rates, inflation } = assumptions(state), rate = rates[scenario], drawYears = p.drawYears ?? RETIREMENT_DEFAULTS.drawYears;
  const { livrets, livretRate, invested } = savedParts(state), monthly = p.monthly ?? plannedMonthly(state, today.getMonth()), years = p.leaveAge - age;
  const a = project(livrets, 0, years, livretRate, inflation, drawYears), b = project(invested, monthly, years, rate, inflation, drawYears);
  const capital = a.capital + b.capital, fromSavings = a.fromSavings + b.fromSavings;
  return { years, age, leaveAge: p.leaveAge, pension: p.pension, wanted: p.wanted ?? 0, livrets, livretRate, invested, monthly, rate, inflation, drawYears, capital, fromSavings, total: p.pension + fromSavings };
}
