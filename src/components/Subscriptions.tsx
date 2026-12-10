import type { RealOp } from '@/types';
import { findSubscriptions } from '@/subscriptions';
import { eur, eur0 } from '@/format';
import { SortTh, useSort } from '@/components/SortHeader';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Spending found every month in the imported statements, with what it costs a year. */
export default function Subscriptions({ ops }: { ops: RealOp[] }) {
  const months = new Set(ops.map((o) => o.date.slice(0, 7))).size;
  const { sort, toggle, apply } = useSort('abonnements', { name: 'text', seen: 'number', monthly: 'number', yearly: 'number' }, null);
  if (!ops.length) return null;
  const subs = apply(findSubscriptions(ops), (x, k) => k === 'name' ? x.label : k === 'seen' ? x.months : k === 'yearly' ? x.yearly : x.monthly);
  const monthly = subs.reduce((s, x) => s + x.monthly, 0);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Dépenses qui reviennent chaque mois</h2>
        {subs.length > 0 && <span className="num text-[13px] text-ink-muted">{eur(monthly)} / mois · <span className="font-semibold text-ink">{eur0(monthly * 12)} / an</span></span>}
      </div>
      {months < 2 ? (
        <p className="mt-1.5 text-[13px] text-ink-muted">Importe au moins deux mois de relevés pour repérer tes abonnements.</p>
      ) : !subs.length ? (
        <p className="mt-1.5 text-[13px] text-ink-muted">Aucune dépense qui revient chaque mois dans tes {months} mois de relevés.</p>
      ) : (
        <>
          <table className="num mt-3 w-full text-[13px]">
            <thead className="text-xs text-ink-muted"><tr><SortTh k="name" label="Nom" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" /><SortTh k="seen" label="Vu" title="Nombre de mois où la dépense apparaît" sort={sort} onSort={toggle} className="py-1.5 text-left font-normal" />
              <SortTh k="monthly" label="Par mois" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" /><SortTh k="yearly" label="Par an" sort={sort} onSort={toggle} right className="py-1.5 text-right font-normal" /></tr></thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.label} className="border-t border-line text-ink">
                  <td className="py-1.5"><span className="font-medium">{s.label}</span> <span className="text-xs text-ink-muted">{s.category}</span></td>
                  <td className={`py-1.5 ${s.changed ? 'text-accent-amber' : 'text-ink-muted'}`}>
                    {s.changed ? `prix ${s.changed.to > s.changed.from ? 'monté' : 'baissé'} en ${MONTHS[Number(s.changed.month.slice(5, 7)) - 1]} (${eur(s.changed.from)} → ${eur(s.changed.to)})` : `${s.months} mois`}
                  </td>
                  <td className="py-1.5 text-right">{eur(s.monthly)}</td><td className="py-1.5 text-right">{eur0(s.yearly)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Trouvé dans tes relevés importés : même bénéficiaire, un paiement par mois, montant proche.</p>
        </>
      )}
    </div>
  );
}
