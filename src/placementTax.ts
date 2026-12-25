import type { AppState, BrokerEnvelope } from '@/types';
import type { Rates } from '@/rates';
import { computePositions } from '@/positions';
import { realizedGains } from '@/realized';
import { dividendEur } from '@/returnRate';
import { yearsSince } from '@/envelopeTax';

export interface PlacementTaxRow {
  id: string; name: string; kind: BrokerEnvelope['kind'];
  /** Gain counted by the app: lines held, plus past sales and dividends when they stay inside (PEA, assurance vie). */
  gain: number;
  /** Tax and social charges if everything were taken out today; null when it can't be told. */
  tax: number | null;
  rate: string;
  note: string;
  /** Day a lighter taxation starts (5 years of a PEA, 8 years of an assurance vie), when still ahead. */
  betterOn?: string;
}
export interface PlacementTax {
  rows: PlacementTaxRow[];
  /** Sales of the year on the ordinary accounts (CTO), gains minus losses, and the tax due the year after. */
  sales: { net: number; tax: number; gains: number; losses: number } | null;
  /** Lines of the CTO now below their cost: selling them would lower a taxable gain of the year. */
  latentLoss: number;
}

const pct = (v: number) => `${String(+v.toFixed(1)).replace('.', ',')}\u00a0%`;
const anniversary = (iso: string, years: number) => { const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() + years); return d.toISOString().slice(0, 10); };

/** What each account would pay if it were emptied today, and what the year's sales already cost. Estimates, at the flat rates. */
export function placementTax(state: Pick<AppState, 'brokerEnvelopes' | 'brokerOrders' | 'holdings' | 'dividends'>, rates: Rates, couple: boolean, today = new Date()): PlacementTax {
  const ps = rates.prelevementsSociaux;
  const flat = ps.pfuImpot + ps.general;
  const positions = computePositions(state).filter((p) => p.qty > 1e-6);
  const everSold = realizedGains(state).lines;
  const rows: PlacementTaxRow[] = [];
  for (const e of state.brokerEnvelopes) {
    const mine = positions.filter((p) => p.envelopeId === e.id);
    const latent = mine.reduce((s, p) => s + p.pnl, 0);
    if (!mine.length) continue;
    const inside = everSold.filter((l) => l.envelopeId === e.id).reduce((s, l) => s + l.gain, 0)
      + (state.dividends ?? []).filter((d) => d.envelopeId === e.id).reduce((s, d) => s + dividendEur(d, state.brokerEnvelopes), 0);
    const age = yearsSince(e.openedOn, today);
    const base = { id: e.id, name: e.name, kind: e.kind };
    const at = (gain: number, rate: number) => Math.max(0, gain) * (rate / 100);
    if (e.kind === 'CTO') rows.push({ ...base, gain: latent, tax: at(latent, flat), rate: pct(flat), note: 'Payé seulement sur ce que tu vends' });
    else if (e.kind === 'PEA' || e.kind === 'PEA-PME') {
      const gain = latent + inside;
      if (age === null) rows.push({ ...base, gain, tax: null, rate: `${pct(ps.general)} ou ${pct(flat)}`, note: 'Indique sa date d’ouverture (1er versement) dans Investissements' });
      else if (age >= 5) rows.push({ ...base, gain, tax: at(gain, ps.general), rate: pct(ps.general), note: 'Plus de 5 ans : prélèvements sociaux seulement' });
      else rows.push({ ...base, gain, tax: at(gain, flat), rate: pct(flat), note: `Puis ${pct(ps.general)} 5 ans après ton premier versement`, betterOn: anniversary(e.openedOn!, 5) });
    } else if (e.kind === 'Assurance Vie') {
      const gain = latent + inside;
      const ab = rates.assuranceVie.abattement8ans[couple ? 'couple' : 'seul'];
      const before8 = ps.pfuImpot + ps.assuranceVieFoncier;
      if (age === null) rows.push({ ...base, gain, tax: null, rate: '—', note: 'Indique sa date d’ouverture dans Investissements' });
      else if (age >= 8) rows.push({ ...base, gain, tax: at(gain, ps.assuranceVieFoncier) + Math.max(0, gain - ab) * 0.075, rate: `${pct(ps.assuranceVieFoncier)} + 7,5\u00a0%`, note: `Les 7,5\u00a0% ne comptent qu’au-delà de ${ab.toLocaleString('fr-FR')}\u00a0€ de gains par an` });
      else rows.push({ ...base, gain, tax: at(gain, before8), rate: pct(before8), note: 'Allégé une fois ses 8 ans passés', betterOn: anniversary(e.openedOn!, 8) });
    } else rows.push({ ...base, gain: latent, tax: null, rate: 'à la retraite', note: 'Dépend de ta tranche à la sortie et de ce que tu as déduit' });
  }
  const ctos = new Set(state.brokerEnvelopes.filter((e) => e.kind === 'CTO').map((e) => e.id));
  const sold = realizedGains(state, today.getFullYear()).lines.filter((l) => ctos.has(l.envelopeId));
  const gains = sold.filter((l) => l.gain > 0).reduce((s, l) => s + l.gain, 0);
  const losses = sold.filter((l) => l.gain < 0).reduce((s, l) => s + l.gain, 0);
  const net = gains + losses;
  const latentLoss = positions.filter((p) => ctos.has(p.envelopeId) && p.pnl < 0).reduce((s, p) => s + p.pnl, 0);
  return { rows, sales: sold.length ? { net, tax: Math.max(0, net) * (flat / 100), gains, losses } : null, latentLoss };
}
