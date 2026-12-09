import type { BrokerFeeProfile, BrokerEnvelopeKind, FeeTier } from '@/types';

/** Legal cap on order fees in a PEA / PEA-PME for orders placed online (0.5 % of the amount). */
export const PEA_ONLINE_FEE_CAP = 0.5;

/**
 * Brokerage fee of one order. A tier reads: a flat `fixedFee` up to `upTo`,
 * then `pctAfter` % of the whole amount, never below `minFee`.
 * (BoursoBank Découverte: 1,99 € up to 500 €, then 0,60 % of the order.)
 */
export function brokerFee(profile: BrokerFeeProfile | null | undefined, amount: number, opts: { etf?: boolean; envKind?: BrokerEnvelopeKind } = {}): number {
  if (!profile || !(amount > 0)) return 0;
  const tiers: FeeTier[] = opts.etf && profile.etfTiers?.length ? profile.etfTiers : profile.tiers;
  if (!tiers.length) return 0;
  const sorted = [...tiers].sort((a, b) => a.upTo - b.upTo);
  const tier = sorted.find((t) => amount <= t.upTo);
  let fee: number;
  if (tier) fee = tier.fixedFee;
  else {
    const last = sorted[sorted.length - 1];
    fee = (amount * last.pctAfter) / 100;
    if (last.minFee && fee < last.minFee) fee = last.minFee;
  }
  if (opts.envKind === 'PEA' || opts.envKind === 'PEA-PME') fee = Math.min(fee, (amount * PEA_ONLINE_FEE_CAP) / 100);
  return +fee.toFixed(2);
}

/** One-line summary of a profile: "1,99 € jusqu’à 500 €, puis 0,6 %". */
export function feeSummary(p: BrokerFeeProfile): string {
  const t = [...p.tiers].sort((a, b) => a.upTo - b.upTo).at(-1);
  if (!t) return 'aucun frais';
  const n = (v: number) => String(+v.toFixed(2)).replace('.', ',');
  return `${n(t.fixedFee)} € jusqu’à ${Math.round(t.upTo).toLocaleString('fr-FR')} €, puis ${n(t.pctAfter)} %${t.minFee ? ` (min ${n(t.minFee)} €)` : ''}`;
}
