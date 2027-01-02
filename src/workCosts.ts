import type { TaxParams, TaxProfile } from '@/types';
import { computeAbattement } from '@/tax';

/**
 * Official scale per km of a car (order of 27 March 2023, unchanged since; to read again each spring): up to 5 000 km, up to
 * 20 000 km (rate, fixed part), beyond. It holds wear, upkeep, tyres, fuel, insurance and leasing rents, not tolls or parking.
 */
const CAR: Record<number, [number, number, number, number]> = {
  3: [0.529, 0.316, 1065, 0.37], 4: [0.606, 0.34, 1330, 0.407], 5: [0.636, 0.357, 1395, 0.427], 6: [0.665, 0.374, 1457, 0.447], 7: [0.697, 0.394, 1515, 0.47],
};
/** Beyond 40 km one way, only the first 40 count, except for a good reason. */
export const MAX_KM = 40;

export function carCosts(kmYear: number, cv: number, electric = false): number {
  const [low, mid, fixed, high] = CAR[Math.min(7, Math.max(3, Math.round(cv)))];
  const d = Math.max(0, kmYear);
  return (d <= 5000 ? d * low : d <= 20000 ? d * mid + fixed : d * high) * (electric ? 1.2 : 1);
}

export interface RealCostsResult {
  /** Enough is typed to compare; `needSalary`: in a couple, one's own salary is missing (each chooses for themselves). */
  ready: boolean; needSalary: boolean;
  kmYear: number; car: number;
  /** `gross` goes in the return; `net` = without what the employer paid back (added to the salary), which is what is compared with `auto`, the automatic 10 %. */
  gross: number; net: number; auto: number; better: boolean;
}

/** An employee's real work expenses against the automatic 10 %. */
export function realCosts(prof: TaxProfile, couple: boolean, params: TaxParams): RealCostsResult {
  const c = prof.realCosts ?? {}, income = prof.income ?? 0;
  const own = couple ? Math.min(income, c.salary ?? 0) : income;
  const kmYear = Math.min(MAX_KM, c.km ?? 0) * 2 * (c.days ?? 0);
  const car = kmYear > 0 && c.cv ? carCosts(kmYear, c.cv, c.electric) : 0;
  const gross = car + (c.other ?? 0), net = Math.max(0, gross - (c.paidBack ?? 0));
  const auto = own > 0 ? computeAbattement(own, params.abattements.salarie) : 0;
  const needSalary = gross > 0 && couple && !c.salary, ready = gross > 0 && own > 0 && (prof.status ?? 'salarie') === 'salarie';
  return { ready, needSalary, kmYear, car, gross, net, auto, better: ready && net > auto };
}

/** The tax parameters with the real expenses in place of the automatic 10 %, when they are better; the other of the couple keeps the 10 %. */
export function withRealCosts(params: TaxParams, prof: TaxProfile, couple: boolean): TaxParams {
  const r = realCosts(prof, couple, params);
  if (!r.better) return params;
  const others = couple ? (prof.income ?? 0) - Math.min(prof.income ?? 0, prof.realCosts?.salary ?? 0) : 0;
  const min = r.net + (others > 0 ? computeAbattement(others, params.abattements.salarie) : 0);
  return { ...params, abattements: { ...params.abattements, salarie: { ...params.abattements.salarie, rate: 0, min, hasMin: true, hasMax: false } } };
}
