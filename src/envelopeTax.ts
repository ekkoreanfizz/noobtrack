import type { BrokerEnvelope } from '@/types';

/** Whole years between an ISO date and today. */
export function yearsSince(iso?: string, today = new Date()): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  let y = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) y -= 1;
  return Math.max(0, y);
}

const SHELTERED = new Set(['PEA', 'PEA-PME', 'Assurance Vie', 'PER']);

/** Envelopes in which selling a security triggers no tax while the money stays inside. */
export const taxedAtSale = (env: Pick<BrokerEnvelope, 'kind'>): boolean => !SHELTERED.has(env.kind);

/** One-line French summary of how gains are taxed on withdrawal, for PEA-type envelopes. */
export function peaStatus(env: Pick<BrokerEnvelope, 'kind' | 'openedOn'>, socialContrib: number): string | null {
  if (env.kind !== 'PEA' && env.kind !== 'PEA-PME') return null;
  const age = yearsSince(env.openedOn);
  const ps = `${String(socialContrib).replace('.', ',')} %`;
  if (age === null) return 'Date d’ouverture non renseignée : fiscalité au retrait inconnue.';
  if (age >= 5) return `Ouvert depuis ${age} ans : au retrait, gains exonérés d’impôt, seuls ${ps} de prélèvements sociaux.`;
  return `Ouvert depuis ${age} an${age > 1 ? 's' : ''} : un retrait avant 5 ans clôture le plan (sauf exceptions), gains imposés à la flat tax.`;
}
