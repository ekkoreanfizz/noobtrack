import type { AppState, EstatePlan } from '@/types';
import { wealthTotals } from '@/wealth';
import { computePositions } from '@/positions';
import { cashEur } from '@/fx';

/**
 * Page « Avenir », tab Transmission: what the heirs would pay if the estate were settled today.
 * Scales and allowances: service-public.gouv.fr F35794 (page checked by the administration on 19 August 2026);
 * life insurance: impots.gouv.fr; shares of the spouse and children: service-public.gouv.fr F1270 (read in December 2026).
 */
export const ESTATE_CHECKED = 'décembre 2026';
type Bracket = [upTo: number, pct: number];
const LINE: Bracket[] = [[8072, 5], [12109, 10], [15932, 15], [552324, 20], [902838, 30], [1805677, 40], [Infinity, 45]];
const SIBLING: Bracket[] = [[24430, 35], [Infinity, 45]];
export const HEIRS: Record<NonNullable<EstatePlan['heirs']>, { one: string; many: string; allowance: number; scale: Bracket[] }> = {
  enfant: { one: 'enfant', many: 'enfants', allowance: 100000, scale: LINE },
  frere: { one: 'frère ou sœur', many: 'frères et sœurs', allowance: 15932, scale: SIBLING },
  neveu: { one: 'neveu ou nièce', many: 'neveux et nièces', allowance: 7967, scale: [[Infinity, 55]] },
  autre: { one: 'autre personne', many: 'autres personnes', allowance: 1594, scale: [[Infinity, 60]] },
};
const INSURED_ALLOWANCE = 152500, INSURED_FIRST = 700000;

export function scaleTax(taxable: number, scale: Bracket[]): number {
  let tax = 0, from = 0;
  for (const [upTo, pct] of scale) { if (taxable <= from) break; tax += ((Math.min(taxable, upTo) - from) * pct) / 100; from = upTo; }
  return tax;
}
/** Life insurance paid in before 70, per person who receives it. */
export const insuredTax = (part: number) => { const t = Math.max(0, part - INSURED_ALLOWANCE); return Math.min(t, INSURED_FIRST) * 0.2 + Math.max(0, t - INSURED_FIRST) * 0.3125; };

export interface Estate {
  /** The user's own share of the net worth without life insurance and PER, and those contracts. */
  own: number; insured: number;
  spouse: number; perHeir: number; insuredPerHeir: number; insuredSpouse: number;
  count: number; allowance: number;
  taxPerHeir: number; insuredTaxPerHeir: number; tax: number;
  /** What the heirs could receive on top without any tax. */
  room: number;
}

/** Null when the heirs are not known, or when the case is beyond this simple reading (married without children). */
export function estateOf(state: AppState): Estate | null {
  const p = state.estate;
  if (!p?.heirs || !p.couple) return null;
  const count = Math.max(1, p.count ?? 1);
  if (p.couple === 'marie' && p.heirs !== 'enfant') return null;
  const contracts = new Set(state.brokerEnvelopes.filter((e) => e.kind === 'Assurance Vie' || e.kind === 'PER').map((e) => e.id));
  const insured = computePositions(state).filter((x) => contracts.has(x.envelopeId)).reduce((s, x) => s + x.value, 0)
    + state.brokerEnvelopes.filter((e) => contracts.has(e.id)).reduce((s, e) => s + cashEur(e), 0);
  const share = p.couple === 'non' ? 100 : p.share ?? 50;
  const own = Math.max(0, ((wealthTotals(state).netWorth - insured) * share) / 100);
  // Married: a quarter in full ownership for the spouse (the choice open in every case), nothing without a will for a PACS partner.
  const spouse = p.couple === 'marie' ? own / 4 : 0;
  const perHeir = (own - spouse) / count;
  const toSpouse = p.couple !== 'non' && (p.insured ?? 'conjoint') === 'conjoint';
  const insuredPerHeir = toSpouse ? 0 : insured / count;
  const h = HEIRS[p.heirs];
  const taxPerHeir = scaleTax(Math.max(0, perHeir - h.allowance), h.scale), insuredTaxPerHeir = insuredTax(insuredPerHeir);
  return {
    own, insured, spouse, perHeir, insuredPerHeir, insuredSpouse: toSpouse ? insured : 0, count, allowance: h.allowance,
    taxPerHeir, insuredTaxPerHeir, tax: (taxPerHeir + insuredTaxPerHeir) * count, room: Math.max(0, h.allowance - perHeir) * count,
  };
}
