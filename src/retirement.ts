import { isOpen } from '@/closeAccount';
import type { AppState, RetirementPlan } from '@/types';
import { getMonthData } from '@/budgetPlan';
import { wealthTotals } from '@/wealth';
import { isRetirementPlan } from '@/employee';

/** Page « Avenir », tab Retraite: a simple projection, everything in euros of today. */
export const RETIREMENT_DEFAULTS = { rate: 6, inflation: 2, drawYears: 25 };

export const SCENARIOS = [
  { key: 'low', field: 'rateLow', label: 'Prudent', color: '#BA7517' },
  { key: 'mid', field: 'rate', label: 'Moyen', color: '#378ADD' },
  { key: 'high', field: 'rateHigh', label: 'Favorable', color: '#1D9E75' },
] as const;
export type ScenarioKey = (typeof SCENARIOS)[number]['key'];
/** The assumptions shared with Projection and the dividends: three yearly returns (Retraite only uses `rate`, the middle one) and the rise in prices. */
export function assumptions(state: Pick<AppState, 'retirement'>) {
  const p = state.retirement?.ratesV === 2 ? state.retirement : { ...state.retirement, rate: undefined, rateLow: undefined, rateHigh: undefined }, rate = p.rate ?? RETIREMENT_DEFAULTS.rate;
  return { rate, rates: { low: p.rateLow ?? Math.max(0, rate - 2), mid: rate, high: p.rateHigh ?? rate + 2 }, inflation: p.inflation ?? RETIREMENT_DEFAULTS.inflation };
}
/** A return typed by the user: those from before 4, 6 and 8 % don't come back with it. */
export const withRate = (p: RetirementPlan | undefined, patch: Pick<RetirementPlan, 'rate' | 'rateLow' | 'rateHigh'>): RetirementPlan =>
  ({ ...p, ...(p?.ratesV !== 2 && { rate: undefined, rateLow: undefined, rateHigh: undefined }), ratesV: 2, ...patch });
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
/** What the savings accounts earn together: the average of theirs, on what earns interest (of their rates while they are empty). */
const livretRateOf = (own: AppState['savingsAccounts'], t: { savingsTotal: number; savingsInterest: number }) =>
  (t.savingsTotal > 0 ? (t.savingsInterest / t.savingsTotal) * 100 : own.length ? own.reduce((s, a) => s + a.rate, 0) / own.length : 0);
/** Only these accounts are left: what they hold is then worked out as everywhere else. */
function only(state: AppState, ids: Set<string>): AppState {
  const kept = <T extends { envelopeId?: string }>(list: T[] | undefined) => (list ?? []).filter((x) => ids.has(`broker:${x.envelopeId}`));
  return {
    ...state, savingsAccounts: state.savingsAccounts.filter((a) => ids.has(`savings:${a.id}`)), brokerEnvelopes: (state.brokerEnvelopes ?? []).filter((e) => ids.has(`broker:${e.id}`)),
    holdings: kept(state.holdings), brokerOrders: kept(state.brokerOrders), employeePlans: (state.employeePlans ?? []).filter((x) => ids.has(`plan:${x.id}`)),
  };
}
/** Every account with money, and whether it counts for the retirement. Until the user picks, only those made for it: PER, PER collectif, PERCO. */
export function retirementAccounts(state: AppState) {
  const picked = state.retirement?.counts;
  const all = [
    ...(state.brokerEnvelopes ?? []).filter(isOpen).map((e) => ({ id: `broker:${e.id}`, name: e.name, made: e.kind === 'PER' })),
    ...(state.employeePlans ?? []).map((x) => ({ id: `plan:${x.id}`, name: x.name, made: isRetirementPlan(x.kind) })),
    ...state.savingsAccounts.map((a) => ({ id: `savings:${a.id}`, name: a.name, made: false })),
  ];
  return all.map(({ made, ...a }) => { const t = wealthTotals(only(state, new Set([a.id]))); return { ...a, value: t.savingsTotal + t.investmentsTotal + t.employeeSavingsTotal, on: picked ? picked.includes(a.id) : made }; }).filter((a) => a.value > 0 || a.on);
}
/**
 * What is put aside for the retirement. The savings accounts keep their own rate (the average of theirs, on what earns interest); the rest earns the return typed.
 * With nothing but savings accounts ticked, the monthly payments go there too (`onlyLivrets`) and earn their rate, not that of the markets.
 */
export function savedParts(state: AppState) {
  const ids = new Set(retirementAccounts(state).filter((a) => a.on).map((a) => a.id)), kept = only(state, ids), own = kept.savingsAccounts;
  const t = wealthTotals(kept), livrets = t.savingsTotal;
  return { livrets, livretRate: livretRateOf(own, t), invested: t.investmentsTotal + t.employeeSavingsTotal, onlyLivrets: own.length > 0 && own.length === ids.size };
}
/** All the savings in two parts, for the card Projection: what sits on savings accounts, and what the budget sends there, keeps their rate. */
export function savingsSplit(state: AppState, month: number) {
  const t = wealthTotals(state), ids = new Set(state.savingsAccounts.map((a) => `savings:${a.id}`)), all = plannedMonthly(state, month), invested = t.investmentsTotal + t.employeeSavingsTotal;
  // Nothing but savings accounts: what has no account named goes there too.
  const toLivrets = (getMonthData(state, month).budgetSavings ?? []).reduce((s, x) => s + ((x.target ? ids.has(x.target) : invested === 0 && ids.size > 0) ? x.amount || 0 : 0), 0);
  return { livrets: t.savingsTotal, livretRate: livretRateOf(state.savingsAccounts, t), livretMonthly: toLivrets, invested, monthly: all - toLivrets };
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
export function retirementOf(state: AppState, today = new Date()): Retirement | null {
  const p = state.retirement, age = ageNow(p, today.getFullYear());
  if (!p || !age || !p.leaveAge || p.pension === undefined || p.leaveAge < age) return null;
  const { rate, inflation } = assumptions(state), drawYears = p.drawYears ?? RETIREMENT_DEFAULTS.drawYears;
  const { livrets, livretRate, invested, onlyLivrets } = savedParts(state), monthly = p.monthly ?? 0, years = p.leaveAge - age;
  const a = project(livrets, onlyLivrets ? monthly : 0, years, livretRate, inflation, drawYears), b = project(invested, onlyLivrets ? 0 : monthly, years, rate, inflation, drawYears);
  const capital = a.capital + b.capital, fromSavings = a.fromSavings + b.fromSavings;
  return { years, age, leaveAge: p.leaveAge, pension: p.pension, wanted: p.wanted ?? 0, livrets, livretRate, invested, monthly, rate, inflation, drawYears, capital, fromSavings, total: p.pension + fromSavings };
}
