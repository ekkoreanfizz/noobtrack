import type { Valuable } from '@/types';
import { eur0, fr } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { SortTh, type Sort } from '@/components/SortHeader';
import { gainPct, gainTone } from '@/components/valuables/words';
import { familyOf, placeOf, tintOf } from '@/shelves';
import { currentValue, isStale, lastEstimate, paidTotal, qty, unitValue } from '@/valuables';

export const COLS = { name: 'text', bought: 'number', paid: 'number', value: 'number', date: 'number', gain: 'number' } as const;
export type Col = keyof typeof COLS;
export const NAMES: Record<Col, string> = { value: 'Valeur', gain: 'Plus-value', name: 'Nom', paid: 'Prix payé', bought: 'Date d’achat', date: 'Date du prix' };
export const sortValue = (v: Valuable, k: Col) => (k === 'name' ? v.name : k === 'bought' ? v.purchaseDate : k === 'paid' ? (v.purchasePrice > 0 ? paidTotal(v) : null) : k === 'value' ? currentValue(v) : k === 'date' ? lastEstimate(v)?.date : gainPct(v));
const monthFr = (iso?: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

/** The same objects as a table that sorts by its titles. */
export default function ObjectList({ items, sort, onSort, onOpen }: { items: Valuable[]; sort: Sort<Col>; onSort: (k: Col) => void; onOpen: (v: Valuable) => void }) {
  const th = (k: Col, label: string, right = true) => <SortTh k={k} label={label} sort={sort} onSort={onSort} right={right} className={`py-2 font-medium ${right ? 'pl-3 text-right' : 'text-left'}`} />;
  return (
    <section aria-label="Liste des objets" className={`${DASH_FRAME} px-6 py-3`}>
      <div className="overflow-x-auto">
        <table className="num w-full min-w-[620px] text-[13.5px]">
          <thead><tr className="text-[12.5px] text-ink-muted">{th('name', 'Objet', false)}{th('bought', 'Acheté en')}{th('paid', 'Payé')}{th('value', 'Valeur')}{th('date', 'Prix de')}{th('gain', '+/−')}</tr></thead>
          <tbody>
            {items.map((v) => {
              const n = qty(v), p = gainPct(v), old = isStale(v);
              return (
                <tr key={v.id} data-glide={v.id} className="border-t border-line-soft">
                  <td className="py-2" title={v.note}>
                    <button type="button" onClick={() => onOpen(v)} className="text-left font-medium text-ink hover:underline">{v.name}</button>{n > 1 && <span className="ml-1.5 text-ink-muted">×{n}</span>}
                    <div className="text-xs text-ink-muted"><span aria-hidden style={{ color: tintOf(familyOf(v)) }}>●</span> {placeOf(v)}{n > 1 && ` · ${eur0(unitValue(v))} l’un`}</div>
                  </td>
                  <td className="py-2 pl-3 text-right text-ink-muted">{monthFr(v.purchaseDate)}</td>
                  <td className="py-2 pl-3 text-right text-ink-muted">{v.purchasePrice > 0 ? eur0(paidTotal(v)) : '—'}</td>
                  <td className="py-2 pl-3 text-right font-medium text-ink">{eur0(currentValue(v))}</td>
                  <td className={`py-2 pl-3 text-right ${old ? 'text-accent-amber' : 'text-ink-muted'}`} title={old ? 'Prix de plus de six mois' : undefined}>{monthFr(lastEstimate(v)?.date)}</td>
                  <td className={`py-2 pl-3 text-right ${gainTone(p)}`}>{p === null ? '—' : `${p >= 0 ? '+' : '−'}${fr(Math.abs(p), 1)}\u00a0%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
