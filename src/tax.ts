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
}

export function computeAbattement(netImposable: number, abat: AbattementConfig): number {
  const raw = netImposable * (abat.rate / 100);
  let result = raw;
  if (abat.hasMin && result < abat.min) result = abat.min;
  if (abat.hasMax && result > abat.max) result = abat.max;
  return result;
}

export function computeIncomeTax(netImposable: number, params: TaxParams, status: ProfessionalStatus, parts: number = 1): IncomeTaxResult {
  const abattement = computeAbattement(netImposable, params.abattements[status]);
  const base = Math.max(0, netImposable - abattement);
  const p = parts > 0 ? parts : 1;
  const quotientParPart = base / p;

  const sorted = [...params.brackets].sort((a, b) => a.limit - b.limit);
  const brackets: BracketDetail[] = [];
  let impotParPart = 0;
  let tmi = 0;

  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i].limit;
    const to = i < sorted.length - 1 ? sorted[i + 1].limit : Infinity;
    if (quotientParPart <= from) {
      brackets.push({ rate: sorted[i].rate, from, to: to === Infinity ? 0 : to, taxable: 0, tax: 0 });
      continue;
    }
    const taxable = Math.min(quotientParPart, to) - from;
    const tax = taxable * (sorted[i].rate / 100);
    impotParPart += tax;
    if (tax > 0) tmi = sorted[i].rate;
    brackets.push({ rate: sorted[i].rate, from, to: to === Infinity ? 0 : to, taxable, tax });
  }

  const impotBrut = impotParPart * p;

  let decote = 0;
  if (impotBrut > 0 && impotBrut < params.decoteSeuil) {
    decote = (params.decoteSeuil - impotBrut) * params.decoteReducer;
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
  };
}

export interface PerResult {
  cap: number;
  deductible: number;
  reduction: number;
  coutReel: number;
}

export function computePer(payment: number, netImposable: number, params: TaxParams, tmi: number): PerResult {
  const cap = Math.max(params.perCapMin, Math.min(netImposable * (params.perCapRate / 100), params.perCapMax));
  const deductible = Math.min(payment, cap);
  const reduction = deductible * (tmi / 100);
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

export function computeDons66(amount: number, netImposable: number, params: TaxParams): DonsResult {
  const plafond = netImposable * (params.dons66CapRate / 100);
  const deductible = Math.min(amount, plafond);
  const reduction = deductible * (params.dons66Rate / 100);
  return { deductible, reduction, coutReel: amount - reduction, plafond };
}
