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

/**
 * BoursoBank: no brokerage on the purchase of the Amundi ETF, 100 € at least, since 5 October 2026 (the sale is paid).
 * Price list applicable on that day, pages « Courtage ETF » and « Montant d'ordre minimum à l'achat ». Almost all the Amundi ETF are in
 * the offer, not the leveraged ones: the order panel lets the user say otherwise, as for the offers of before (other issuers, other minimums).
 */
export const FREE_ETF = { from: '2026-10-05', min: 100 };
export const hasFreeEtf = (p: BrokerFeeProfile | null | undefined) => !!p?.etfTiers?.length && p.etfTiers.every((t) => !t.fixedFee && !t.pctAfter);

/** True when this purchase is known to be free of brokerage. */
export function freeEtfPurchase(p: BrokerFeeProfile | null | undefined, o: { etf: boolean; name: string; date: string; amount: number }): boolean {
  return hasFreeEtf(p) && p!.id.startsWith('boursobank_') && o.etf && /\bamundi\b/i.test(o.name) && !/levier|leverag|\b[23]x\b|\(-?[23]x\)|inverse|\bshort\b/i.test(o.name)
    && o.date.slice(0, 10) >= FREE_ETF.from && o.amount >= FREE_ETF.min;
}
