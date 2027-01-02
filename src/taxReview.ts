import { isOpen } from '@/closeAccount';
import type { AppState, ProfessionalStatus, TaxParams } from '@/types';
import { claimed, computeIncomeTax, computePer, type Household } from '@/tax';
import type { PlacementTax } from '@/placementTax';
import type { Rates } from '@/rates';
import { perCaps } from '@/rates';

export type ReviewKind = 'todo' | 'ok' | 'info';
export interface ReviewItem {
  id: string;
  kind: ReviewKind;
  title: string;
  tag: string;
  text: string;
  caveat?: string;
  gain?: string;
  gainNote?: string;
  /** Only counts if done before December 31st. */
  yearEnd?: boolean;
}

const eur0 = (n: number) => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, '\u00a0')}\u00a0€`;
const pct = (v: number) => `${String(+v.toFixed(2)).replace('.', ',')}\u00a0%`;
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export interface ReviewInput {
  income: number;
  status: ProfessionalStatus;
  parts: number;
  household?: Household;
  perPayment: number;
  /** Cap read on the tax notice (unused caps of past years included), if typed. */
  perCapNotice?: number;
  /** Last year's income, which the cap is worked out on; missing: this year's. */
  lastIncome?: number;
  /** Caps left unused in the past years (TaxProfile). */
  perUnused?: Record<string, number>;
}

/** Years whose unused PER cap still counts for payments of `year`: three back (longer from the 2026 caps on, to review in 2029). */
export const unusedYears = (year: number): number[] => [year - 3, year - 2, year - 1];

/** PER cap for the year: the notice's figure if typed, else an estimate from this year's income. */
export function perCapFor(input: ReviewInput, params: TaxParams, rates: Rates, year: number): { cap: number; estimated: boolean; min: number; max: number; /** 10 % of the income, before the floor and the ceiling. */ tenth: number; unused: number } {
  const { min, max } = perCaps(rates, year);
  if (input.perCapNotice && input.perCapNotice > 0) return { cap: input.perCapNotice, estimated: false, min, max, tenth: 0, unused: 0 };
  const income = input.lastIncome || input.income;
  const est = computePer(0, income, { ...params, perCapMin: min, perCapMax: max }, input.status, input.parts).cap;
  const tenth = computeIncomeTax(income, params, input.status, input.parts).netImposableApresAbattement * (params.perCapRate / 100);
  const unused = unusedYears(year).reduce((s, y) => s + (input.perUnused?.[y] ?? 0), 0);
  return { cap: est + unused, estimated: true, min, max, tenth, unused };
}

/**
 * Leads drawn from the user's data. Each one says what is known, what to check,
 * and its limits: they are leads, not advice.
 */
export function taxReview(state: AppState, input: ReviewInput, params: TaxParams, rates: Rates, today = new Date(), placements?: PlacementTax): ReviewItem[] {
  const out: ReviewItem[] = [];
  const year = today.getFullYear();
  const ps = rates.prelevementsSociaux;
  const total = rates.prelevementsSociaux.pfuImpot + ps.general;
  const base = computeIncomeTax(input.income, params, input.status, input.parts, 0, input.household);

  // PER
  if (input.income > 0) {
    const { cap, estimated, min, max } = perCapFor(input, params, rates, year);
    const left = Math.max(0, cap - input.perPayment);
    const expiring = rates.per.expiring.find((x) => x.expireLe.startsWith(String(year)));
    if (left > 0.5) {
      const withPer = computeIncomeTax(input.income, params, input.status, input.parts, Math.min(input.perPayment, cap), input.household);
      const withMore = computeIncomeTax(input.income, params, input.status, input.parts, cap, input.household);
      const gain = Math.max(0, claimed(withPer.impotFinal) - claimed(withMore.impotFinal));
      // No tax left to lower: locking money away would bring nothing, so no lead.
      if (gain >= 1) out.push({
        id: 'per', kind: 'todo', yearEnd: true, title: `PER : encore ${eur0(left)} déductibles en ${year}`, tag: 'avant le 31/12',
        text: `Ton plafond est de ${eur0(cap)}${estimated ? ` (estimé, entre ${eur0(min)} et ${eur0(max)} selon tes revenus de ${year - 1} : ton avis d’impôt donne le chiffre exact)` : ' d’après ton avis d’impôt'}.${expiring ? ` Une fois le plafond de ${year} rempli, ce qui te reste de celui de ${expiring.plafondDe} peut encore servir ; il est perdu après le ${dateFr(expiring.expireLe)}.` : ''}`,
        caveat: `Argent bloqué jusqu’à la retraite, sauf cas prévus comme l’achat de la résidence principale, et imposé à la sortie. Plus de déduction à partir de ${rates.per.noDeductionFromAge ?? 70} ans.`,
        gain: gain > 0 ? `≈ ${eur0(gain)}` : undefined, gainNote: gain > 0 ? 'd’impôt en moins si tu verses tout' : undefined,
      });
    } else {
      out.push({ id: 'per', kind: 'ok', title: 'PER : plafond utilisé', tag: 'fait', text: `Tes versements prévus (${eur0(input.perPayment)}) atteignent ton plafond de ${eur0(cap)}.` });
    }
  }

  // Compte-titres : une vente à perte fait baisser les gains taxés de la même année.
  const net = placements?.sales?.net ?? 0;
  if (placements && net > 0 && placements.latentLoss < -1) {
    const usable = Math.min(net, -placements.latentLoss);
    out.push({
      id: 'pertes', kind: 'todo', yearEnd: true, title: 'Compte-titres : des pertes peuvent effacer des gains', tag: 'avant fin décembre',
      text: `Tes ventes de ${year} ont rapporté ${eur0(net)}, taxés l’an prochain. Des lignes en baisse totalisent ${eur0(-placements.latentLoss)} de perte : une perte vendue cette année se déduit de ces gains.`,
      caveat: 'La vente compte le jour où elle est réglée, en général 2 jours de bourse après l’ordre : n’attends pas le 31. À ne faire que si tu ne crois plus à la ligne. Une perte non utilisée se reporte sur les gains des 10 années suivantes.',
      gain: `≈ ${eur0(usable * (total / 100))}`, gainNote: 'd’impôt en moins au plus',
    });
  }

  // Frais réels (salariés)
  if (input.income > 0 && input.status === 'salarie' && claimed(base.impotFinal) > 0) {
    out.push({
      id: 'frais', kind: 'todo', title: 'Frais réels ou abattement de 10 %', tag: 'à vérifier',
      text: `L’abattement automatique de 10 % te donne ${eur0(base.abattement)} de déduction. Si tes frais professionnels réels (trajets, repas, télétravail…) dépassent ce montant, les déclarer réduit ton impôt.`,
      caveat: 'Il faut garder les justificatifs.', gain: pct(base.tmi), gainNote: `des frais au-delà de ${eur0(base.abattement)}`,
    });
  }

  // PEA et assurance vie ouverts : dans « Tes placements » (placementTax). Ici, seulement ce qui manque.
  const peas = state.brokerEnvelopes.filter((e) => isOpen(e) && (e.kind === 'PEA' || e.kind === 'PEA-PME'));
  const ctos = state.brokerEnvelopes.filter((e) => isOpen(e) && e.kind === 'CTO');
  if (!peas.length && ctos.length) {
    out.push({ id: 'pea-none', kind: 'info', title: 'Pas de PEA', tag: 'à savoir', text: `Sur un compte-titres, les gains paient ${pct(total)}. Pour des actions européennes ou des ETF éligibles, un PEA de plus de 5 ans ne paie que les prélèvements sociaux (${pct(ps.general)}) : le délai de 5 ans court dès le premier versement, même petit.` });
  }

  // Livrets réglementés
  const regulated = state.savingsAccounts.filter((a) => a.presetKey && ['livretA', 'ldds', 'lep', 'livretJeune'].includes(a.presetKey));
  if (regulated.length) {
    const names = regulated.map((a) => a.name);
    out.push({ id: 'livrets', kind: 'ok', title: 'Livrets réglementés', tag: 'déjà optimisé', text: `Les intérêts ${names.length > 1 ? `du ${names.slice(0, -1).join(', du ')} et du ${names[names.length - 1]}` : `du ${names[0]}`} ne paient ni impôt ni prélèvements sociaux.` });
  }

  // Assurance vie
  const av = state.brokerEnvelopes.filter((e) => isOpen(e) && e.kind === 'Assurance Vie');
  const ab = rates.assuranceVie.abattement8ans;
  if (!av.length) {
    out.push({ id: 'av', kind: 'info', title: 'Pas d’assurance vie', tag: 'à savoir', text: `Après 8 ans, les gains retirés profitent d’un abattement annuel de ${eur0(ab.seul)} (${eur0(ab.couple)} pour un couple) sur l’impôt sur le revenu ; les prélèvements sociaux restent dus. Le délai court dès l’ouverture du contrat.` });
  }
  return out;
}
