import GlideBox from '@/components/GlideBox';
import type { AppState, BrokerEnvelope } from '@/types';
import type { ComputedPosition } from '@/positions';
import { contractPreset } from '@/contracts';
import { eur, fr } from '@/format';
import { SortTh, useSort } from '@/components/SortHeader';

/**
 * What the accounts cost in a year, in euros:
 * - paid: brokerage fees and TTF of the year's orders (as recorded);
 * - yearly: assurance vie / PER management fees (UC rate + managed mode) on the money held today,
 *   broker custody and subscription fees. Fees inside the ETF and funds (TER) are not counted.
 */
export function realFees(envs: BrokerEnvelope[], state: AppState, positions: ComputedPosition[], cashEur: (e: BrokerEnvelope) => number, year: number) {
  return envs.map((e) => {
    const orders = state.brokerOrders.filter((o) => o.envelopeId === e.id && o.date.startsWith(String(year)) && o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
    const paid = orders.reduce((s, o) => s + (o.fees || 0) + (o.ttf || 0), 0);
    const held = positions.filter((p) => p.envelopeId === e.id).reduce((s, p) => s + p.value, 0) + cashEur(e);
    let yearly = 0;
    let how = '';
    if (e.contract) {
      const pct = e.contract.fees.mgmtUcPct + e.contract.fees.pilotPct;
      yearly = (held * pct) / 100;
      how = `${fr(pct, 2)} %/an sur ${eur(held, 0)}${contractPreset(e.contract.presetId) ? '' : ' (contrat saisi)'}`;
    } else if (e.brokerId) {
      const p = state.brokerFeeProfiles[e.brokerId];
      yearly = (p?.custodyFee ?? 0) + (p?.monthlyFee ?? 0) * 12;
      how = p ? (yearly > 0 ? 'droits de garde et abonnement' : 'pas de droits de garde') : '';
    }
    return { e, paid, yearly, how };
  });
}

export default function RealFees({ envs, state, positions, cashEur, year }: {
  envs: BrokerEnvelope[]; state: AppState; positions: ComputedPosition[]; cashEur: (e: BrokerEnvelope) => number; year: number;
}) {
  const { sort, toggle, apply } = useSort('frais-reels', { name: 'text', paid: 'number', yearly: 'number' }, null);
  const all = realFees(envs, state, positions, cashEur, year);
  const rows = apply(all, (r, k) => k === 'name' ? r.e.name : k === 'paid' ? r.paid : r.yearly);
  const paid = rows.reduce((s, r) => s + r.paid, 0), yearly = rows.reduce((s, r) => s + r.yearly, 0);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Frais réels {year}</h2>
        <span className="num text-[13px] text-ink-muted"><b className="font-medium text-ink">{eur(paid)}</b> payés{yearly > 0.005 && <> · <b className="font-medium text-ink">≈ {eur(yearly)}</b> par an</>}</span>
      </div>
      <GlideBox order={rows.map((r) => r.e.id).join()}>
      <table className="num mt-2 w-full text-[13px]">
        <thead className="text-ink-muted"><tr><SortTh k="name" label="Compte" sort={sort} onSort={toggle} className="py-1 text-left font-normal" /><SortTh k="paid" label={`Payés en ${year}`} sort={sort} onSort={toggle} right className="pl-2 text-right font-normal" />
          <SortTh k="yearly" label="Par an" sort={sort} onSort={toggle} right className="pl-2 text-right font-normal" /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.e.id} data-glide={r.e.id} className="border-t border-line align-top">
              <td className="py-1.5 text-ink">{r.e.name}<div className="text-xs text-ink-muted">{r.how}</div></td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right text-ink">{eur(r.paid)}</td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right text-ink">{r.e.contract ? '≈ ' : ''}{eur(r.yearly)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </GlideBox>
      <p className="mt-2 text-xs text-ink-muted">« Payés » : courtage et taxe (TTF) de tes ordres. « Par an » : droits de garde, abonnement et, pour une assurance vie ou un PER, gestion estimée sur une année entière avec le montant d’aujourd’hui. Non comptés : les frais internes des ETF et des fonds (déjà déduits de leur cours).</p>
    </div>
  );
}
