import type { TaxParams, ProfessionalStatus, AbattementConfig } from '@/types';

export interface BracketDetail {
  rate: number;
  from: number;
  to: number;
  taxable: number;
  tax: number;
}

export interface IncomeTaxResult {
  netImposable: number;
  netImposableApresAbattement: number;
  abattement: number;
  parts: number;
  quotientParPart: number;
  brackets: BracketDetail[];
  impotBrut: number;
  decote: number;
  impotFinal: number;
  tmi: number;
  /** Shares the brackets are worked out with: without the children when their advantage is capped. */
  bracketParts: number;
  /** Tax saved by the children's shares, once capped. */
  qfAdvantage: number;
  qfCapped: boolean;
}

/** The household behind the shares: without it, 2 shares or more count as a couple. */
export interface Household { couple: boolean; soloParent?: boolean }

/** Shares of a household: +0.5 for each of the first two children, +1 from the third, +0.5 for a lone parent. */
export function householdParts(couple: boolean, children: number, soloParent = false): number {
  const n = Math.max(0, Math.floor(children));
  return (couple ? 2 : 1) + Math.min(n, 2) * 0.5 + Math.max(0, n - 2) + (!couple && soloParent && n > 0 ? 0.5 : 0);
}

const QF_HALF_PART = 1807, QF_SOLO = 4262;
/** Largest tax advantage of the shares above 1 (alone) or 2 (couple). */
function qfCap(extraParts: number, params: TaxParams, soloParent: boolean): number {
  const half = params.qfHalfPart ?? QF_HALF_PART;
  const halves = extraParts * 2;
  return soloParent && halves >= 2 ? (params.qfSoloParent ?? QF_SOLO) + (halves - 2) * half : halves * half;
}

function bracketsOf(perPart: number, params: TaxParams): { brackets: BracketDetail[]; tax: number; tmi: number } {
  const sorted = [...params.brackets].sort((a, b) => a.limit - b.limit);
  let total = 0, tmi = 0;
  const brackets = sorted.map((b, i) => {
    const to = i < sorted.length - 1 ? sorted[i + 1].limit : Infinity;
    const taxable = Math.max(0, Math.min(perPart, to) - b.limit);
    const tax = taxable * (b.rate / 100);
    total += tax;
    if (tax > 0) tmi = b.rate;
    return { rate: b.rate, from: b.limit, to: to === Infinity ? 0 : to, taxable, tax };
  });
  return { brackets, tax: total, tmi };
}

export function computeAbattement(netImposable: number, abat: AbattementConfig): number {
  const raw = netImposable * (abat.rate / 100);
  let result = raw;
  if (abat.hasMin && result < abat.min) result = abat.min;
  if (abat.hasMax && result > abat.max) result = abat.max;
  return result;
}

/**
 * Impôt sur le revenu. `extraDeduction` = charges déductibles du revenu global
 * (ex. versements PER), retirées après l'abattement.
 */
export function computeIncomeTax(netImposable: number, params: TaxParams, status: ProfessionalStatus, parts: number = 1, extraDeduction = 0, household?: Household): IncomeTaxResult {
  const abattement = computeAbattement(netImposable, params.abattements[status]);
  const base = Math.max(0, netImposable - abattement - extraDeduction);
  const p = parts > 0 ? parts : 1;
  const quotientParPart = base / p;

  const couple = household?.couple ?? p >= 2;
  const baseParts = Math.min(p, couple ? 2 : 1);
  const full = bracketsOf(quotientParPart, params);
  const alone = p > baseParts ? bracketsOf(base / baseParts, params) : full;

  // Plafonnement du quotient familial : les parts des enfants ne font pas gagner plus qu'un montant fixé par la loi.
  const withChildren = full.tax * p, withoutChildren = alone.tax * baseParts;
  const floor = withoutChildren - qfCap(p - baseParts, params, !couple && !!household?.soloParent);
  const qfCapped = p > baseParts && floor > withChildren;
  const impotBrut = qfCapped ? floor : withChildren;
  const { brackets, tmi } = qfCapped ? alone : full;

  // Décote (art. 197 CGI) : forfait − taux × impôt brut, dans la limite de l'impôt brut.
  const forfait = couple ? params.decoteForfaitCouple : params.decoteForfaitSeul;
  let decote = 0;
  if (impotBrut > 0) {
    decote = Math.min(impotBrut, Math.max(0, forfait - (params.decoteTaux / 100) * impotBrut));
  }
  const impotFinal = Math.max(0, impotBrut - decote);

  return {
    netImposable,
    netImposableApresAbattement: base,
    abattement,
    parts: p,
    quotientParPart,
    brackets,
    impotBrut,
    decote,
    impotFinal,
    tmi,
    bracketParts: qfCapped ? baseParts : p,
    qfAdvantage: Math.max(0, withoutChildren - impotBrut),
    qfCapped,
  };
}

/** Below this, the tax is worked out but not claimed (CGI, art. 1657, 1 bis). */
const NOT_CLAIMED_UNDER = 61;
export const claimed = (tax: number): number => (tax < NOT_CLAIMED_UNDER ? 0 : tax);

/** Income from which there is something to pay, to 10 € above. */
export function firstTaxedIncome(params: TaxParams, status: ProfessionalStatus, parts: number, household?: Household): number {
  let low = 0, high = 1e6;
  while (high - low > 1) { const mid = (low + high) / 2; if (!claimed(computeIncomeTax(mid, params, status, parts, 0, household).impotFinal)) low = mid; else high = mid; }
  return Math.ceil(high / 10) * 10;
}

export interface PerResult {
  cap: number;
  deductible: number;
  reduction: number;
  coutReel: number;
}

/**
 * PER : le versement se déduit du revenu imposable. Plafond = 10 % des revenus
 * professionnels nets de frais (après abattement), entre un plancher et un plafond.
 * L'économie est l'écart réel d'impôt avec et sans la déduction (pas versement × TMI),
 * ce qui reste juste quand la déduction fait changer de tranche ou joue sur la décote.
 */
export function computePer(payment: number, netImposable: number, params: TaxParams, status: ProfessionalStatus, parts = 1, household?: Household): PerResult {
  const sans = computeIncomeTax(netImposable, params, status, parts, 0, household);
  const revenusPro = sans.netImposableApresAbattement;
  const cap = Math.max(params.perCapMin, Math.min(revenusPro * (params.perCapRate / 100), params.perCapMax));
  const deductible = Math.min(payment, cap);
  const avec = computeIncomeTax(netImposable, params, status, parts, deductible, household);
  const reduction = Math.max(0, sans.impotFinal - avec.impotFinal);
  return { cap, deductible, reduction, coutReel: payment - reduction };
}

export interface DonsResult {
  deductible: number;
  reduction: number;
  coutReel: number;
  plafond: number;
}

export function computeDons75(amount: number, params: TaxParams): DonsResult {
  const plafond = params.dons75Cap;
  const deductible = Math.min(amount, plafond);
  const reduction = deductible * (params.dons75Rate / 100);
  return { deductible, reduction, coutReel: amount - reduction, plafond };
}

/** `revenuImposable` = revenu net imposable du foyer (après abattement et charges déductibles). */
export function computeDons66(amount: number, revenuImposable: number, params: TaxParams): DonsResult {
  const plafond = revenuImposable * (params.dons66CapRate / 100);
  const deductible = Math.min(amount, plafond);
  const reduction = deductible * (params.dons66Rate / 100);
  return { deductible, reduction, coutReel: amount - reduction, plafond };
}

/** Both kinds of gifts together: what exceeds the 75 % cap counts at 66 %, within 20 % of the taxable income. */
export function computeDons(d75: number, d66: number, revenuImposable: number, params: TaxParams) {
  const r75 = computeDons75(d75, params);
  const excess = Math.max(0, d75 - r75.deductible);
  const both = computeDons66(d66 + excess, revenuImposable, params);
  // The excess comes first in the 66 % room, so that each card shows its own share.
  const fromExcess = Math.min(excess, both.deductible) * (params.dons66Rate / 100);
  return { reduction75: r75.reduction + fromExcess, reduction66: both.reduction - fromExcess, plafond66: both.plafond, excess, carried: Math.max(0, d66 + excess - both.deductible) };
}
