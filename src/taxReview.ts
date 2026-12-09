import type { AppState, ProfessionalStatus, TaxParams } from '@/types';
import { computeIncomeTax, computePer } from '@/tax';
import { yearsSince } from '@/envelopeTax';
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
}

const eur0 = (n: number) => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, '\u00a0')}\u00a0€`;
const pct = (v: number) => `${String(+v.toFixed(2)).replace('.', ',')}\u00a0%`;
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export interface ReviewInput {
  income: number;
  status: ProfessionalStatus;
  parts: number;
  perPayment: number;
  /** Cap read on the tax notice (unused caps of past years included), if typed. */
  perCapNotice?: number;
}

/** PER cap for the year: the notice's figure if typed, else an estimate from this year's income. */
export function perCapFor(input: ReviewInput, params: TaxParams, rates: Rates, year: number): { cap: number; estimated: boolean; min: number; max: number } {
  const { min, max } = perCaps(rates, year);
  if (input.perCapNotice && input.perCapNotice > 0) return { cap: input.perCapNotice, estimated: false, min, max };
  const est = computePer(0, input.income, { ...params, perCapMin: min, perCapMax: max }, input.status, input.parts).cap;
  return { cap: est, estimated: true, min, max };
}

/**
 * Leads drawn from the user's data. Each one says what is known, what to check,
 * and its limits: they are leads, not advice.
 */
export function taxReview(state: AppState, input: ReviewInput, params: TaxParams, rates: Rates, today = new Date()): ReviewItem[] {
  const out: ReviewItem[] = [];
  const year = today.getFullYear();
  const lateInYear = today.getMonth() >= 8;
  const ps = rates.prelevementsSociaux;
  const base = computeIncomeTax(input.income, params, input.status, input.parts);

  // PER
  if (input.income > 0) {
    const { cap, estimated, min, max } = perCapFor(input, params, rates, year);
    const left = Math.max(0, cap - input.perPayment);
    const next = perCaps(rates, year + 1);
    const capsText = `Ton plafond change chaque année : 10 % de tes revenus professionnels de l’année précédente, entre ${eur0(min)} et ${eur0(max)} pour ${year}${!next.estimated ? ` (${eur0(next.min)} à ${eur0(next.max)} pour ${year + 1})` : ''}.`;
    const source = estimated
      ? `Estimé à ${eur0(cap)} pour toi d’après ton revenu ; ton avis d’impôt donne le chiffre exact, plafonds non utilisés des années précédentes compris (reportables 5 ans depuis ${2026}).`
      : `D’après ton avis d’impôt : ${eur0(cap)}.`;
    if (left > 0.5) {
      const withPer = computeIncomeTax(input.income, params, input.status, input.parts, Math.min(input.perPayment, cap));
      const withMore = computeIncomeTax(input.income, params, input.status, input.parts, cap);
      const gain = Math.max(0, withPer.impotFinal - withMore.impotFinal);
      out.push({
        id: 'per', kind: 'todo', title: 'PER : il te reste de la place', tag: lateInYear ? 'avant le 31/12' : `en ${year}`,
        text: `${capsText} ${source} Avec ${eur0(input.perPayment)} prévus, ${eur0(left)} restent déductibles.`,
        caveat: `L’argent est bloqué jusqu’à la retraite (sauf cas prévus, comme l’achat de la résidence principale), les sommes déduites sont imposées à la sortie, et les versements ne sont plus déductibles à partir de ${(rates.per as unknown as { noDeductionFromAge?: number }).noDeductionFromAge ?? 70} ans.`,
        gain: gain > 0 ? `≈ ${eur0(gain)}` : undefined, gainNote: gain > 0 ? 'd’impôt en moins' : undefined,
      });
    } else {
      out.push({ id: 'per', kind: 'ok', title: 'PER : plafond utilisé', tag: 'déjà optimisé', text: `${capsText} ${source} Tes versements prévus (${eur0(input.perPayment)}) l’atteignent.` });
    }
  }

  // Frais réels (salariés)
  if (input.income > 0 && input.status === 'salarie' && base.tmi > 0) {
    out.push({
      id: 'frais', kind: 'todo', title: 'Frais réels ou abattement de 10 %', tag: 'à vérifier',
      text: `L’abattement automatique de 10 % te donne ${eur0(base.abattement)} de déduction. Si tes frais professionnels réels (trajets, repas, télétravail…) dépassent ce montant, les déclarer réduit ton impôt.`,
      caveat: 'Il faut garder les justificatifs.', gain: pct(base.tmi), gainNote: `des frais au-delà de ${eur0(base.abattement)}`,
    });
  }

  // PEA
  const peas = state.brokerEnvelopes.filter((e) => e.kind === 'PEA' || e.kind === 'PEA-PME');
  const ctos = state.brokerEnvelopes.filter((e) => e.kind === 'CTO');
  const total = (rates.prelevementsSociaux.pfuImpot ?? 12.8) + ps.general;
  for (const e of peas) {
    const age = yearsSince(e.openedOn, today);
    if (age === null) {
      out.push({ id: `pea-${e.id}`, kind: 'todo', title: `${e.name} : date d’ouverture manquante`, tag: 'à compléter', text: 'C’est elle qui décide de la fiscalité au retrait : avant 5 ans, un retrait clôture le plan (sauf exceptions) et les gains sont imposés ; après 5 ans, seuls les prélèvements sociaux restent dus. Indique-la dans Investissements.' });
    } else if (age >= 5) {
      out.push({ id: `pea-${e.id}`, kind: 'ok', title: `${e.name} de plus de 5 ans`, tag: 'déjà optimisé', text: `Ouvert depuis ${age} ans : à la sortie, tes gains ne paient pas d’impôt sur le revenu, seulement les prélèvements sociaux (${pct(ps.general)}). Plafond de versements : ${eur0((rates as unknown as { pea?: { plafondVersements?: number } }).pea?.plafondVersements ?? 150000)}.`, caveat: `Pour des titres éligibles, le PEA reste plus léger qu’un compte-titres (${pct(total)} sur les gains).` });
    } else {
      const d = new Date(e.openedOn!);
      const five = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 5}`;
      out.push({ id: `pea-${e.id}`, kind: 'info', title: `${e.name} de moins de 5 ans`, tag: 'à savoir', text: `Ouvert le ${dateFr(e.openedOn!)} : jusqu’au ${five}, un retrait clôture le plan (sauf exceptions prévues) et les gains sont imposés à ${pct(total)}. Ensuite, seuls les prélèvements sociaux restent dus.` });
    }
  }
  if (!peas.length && ctos.length) {
    out.push({ id: 'pea-none', kind: 'info', title: 'Pas de PEA', tag: 'à savoir', text: `Sur un compte-titres, les gains paient ${pct(total)}. Pour des actions européennes ou des ETF éligibles, un PEA de plus de 5 ans ne paie que les prélèvements sociaux (${pct(ps.general)}) : le délai de 5 ans court dès l’ouverture, même avec un petit versement.` });
  }

  // Livrets réglementés
  const regulated = state.savingsAccounts.filter((a) => a.presetKey && ['livretA', 'ldds', 'lep', 'livretJeune'].includes(a.presetKey));
  if (regulated.length) {
    const names = regulated.map((a) => a.name);
    out.push({ id: 'livrets', kind: 'ok', title: 'Livrets réglementés', tag: 'déjà optimisé', text: `Les intérêts ${names.length > 1 ? `du ${names.slice(0, -1).join(', du ')} et du ${names[names.length - 1]}` : `du ${names[0]}`} ne paient ni impôt ni prélèvements sociaux.` });
  }

  // Assurance vie
  const av = state.brokerEnvelopes.filter((e) => e.kind === 'Assurance Vie');
  const ab = (rates as unknown as { assuranceVie?: { abattement8ans?: { seul: number; couple: number } } }).assuranceVie?.abattement8ans ?? { seul: 4600, couple: 9200 };
  if (!av.length) {
    out.push({ id: 'av', kind: 'info', title: 'Assurance vie', tag: 'à savoir', text: `Tu n’en as pas. Après 8 ans, les gains retirés profitent d’un abattement annuel de ${eur0(ab.seul)} (${eur0(ab.couple)} pour un couple) sur l’impôt sur le revenu ; les prélèvements sociaux restent dus.`, caveat: 'Le délai de 8 ans court dès l’ouverture du contrat.' });
  } else {
    for (const e of av) {
      const age = yearsSince(e.openedOn, today);
      out.push({ id: `av-${e.id}`, kind: age !== null && age >= 8 ? 'ok' : 'info', title: e.name, tag: age !== null && age >= 8 ? 'plus de 8 ans' : 'à savoir',
        text: age === null ? `Indique sa date d’ouverture : après 8 ans, les gains retirés profitent d’un abattement annuel de ${eur0(ab.seul)} (${eur0(ab.couple)} pour un couple).`
          : age >= 8 ? `Ouvert depuis ${age} ans : chaque année, ${eur0(ab.seul)} de gains retirés (${eur0(ab.couple)} pour un couple) échappent à l’impôt sur le revenu ; les prélèvements sociaux restent dus.`
            : `Ouvert depuis ${age} an${age > 1 ? 's' : ''} : l’abattement de ${eur0(ab.seul)} par an sur les gains retirés s’appliquera après 8 ans.` });
    }
  }
  return out;
}
