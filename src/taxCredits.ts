import type { TaxProfile } from '@/types';

/**
 * Tax credits, given back even beyond the tax. To read again each year: F12 and F8 (service-public.gouv.fr, checked there on
 * 1 January 2027), F1 for union dues (15 April 2026). Home help: the higher caps of a first direct hire or of a disability are not counted.
 */
const HOME = { rate: 0.5, cap: 12000, perChild: 1500, max: 15000 };
export const CARE_CAP = 3500;
const CARE_RATE = 0.5, UNION_RATE = 0.66, UNION_OF_PAY = 0.01;
/** Home help and childcare together; union dues are outside this cap (CGI, art. 200-0 A). */
const GLOBAL_CAP = 10000;

export interface CreditsResult {
  home: number; care: number; union: number; total: number;
  homeCap: number; /** Children under 6 counted. */ under6: number; unionCap: number;
  /** Real work expenses are declared: the dues go in them instead. */ unionInCosts: boolean;
  /** The law's overall cap takes some off. */ capped: boolean;
}

/** `real`: the real work expenses are declared instead of the automatic 10 %. */
export function taxCredits(p: TaxProfile, children: number, couple: boolean, real: boolean): CreditsResult {
  const homeCap = Math.min(HOME.max, HOME.cap + HOME.perChild * children), under6 = Math.min(children, p.under6 ?? 1);
  const home = Math.min(p.homeHelp ?? 0, homeCap) * HOME.rate, care = Math.min(p.childcare ?? 0, CARE_CAP * under6) * CARE_RATE;
  const unionCap = (p.status ?? 'salarie') === 'salarie' ? (p.income ?? 0) * UNION_OF_PAY : 0;
  // In a couple, the dues may be the other one's, who keeps the 10 %.
  const unionInCosts = real && !couple, union = unionInCosts ? 0 : Math.min(p.union ?? 0, unionCap) * UNION_RATE;
  return { home, care, union, total: Math.min(GLOBAL_CAP, home + care) + union, homeCap, under6, unionCap, unionInCosts, capped: home + care > GLOBAL_CAP };
}
