import { useEffect, useRef, useState } from 'react';
import type { Valuable } from '@/types';
import { eur0, fr, isoLocal } from '@/format';
import { DecimalInput, Modal } from '@/components/ui';
import Drawing from '@/components/valuables/Drawing';
import { unitText } from '@/components/valuables/words';
import { monthYear } from '@/chartDates';
import { calm } from '@/motion';
import { familyOf, placeOf, tintOf } from '@/shelves';
import { currentValue, paidTotal, qty, unitValue } from '@/valuables';

/** One object: its drawing, what it is worth, its price over time, and today's price to type. */
export default function ObjectWindow({ v, onClose, onPrice, onEdit, onDelete }: { v: Valuable; onClose: () => void; onPrice: (date: string, value: number) => void; onEdit: () => void; onDelete: () => void }) {
  const n = qty(v), unit = unitValue(v), gain = v.purchasePrice > 0 ? currentValue(v) - paidTotal(v) : null;
  const [price, setPrice] = useState(String(unit || '')), [date, setDate] = useState(isoLocal());
  const bars = [...(v.purchasePrice > 0 ? [{ value: v.purchasePrice, when: 'Payé', date: v.purchaseDate, paid: true }] : []), ...v.estimates.slice(-7).map((e) => ({ value: e.value, when: monthYear(e.date), date: e.date, paid: false }))];
  const top = Math.max(1, ...bars.map((b) => b.value));
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!calm()) chart.current?.querySelectorAll('i').forEach((b, i) => b.animate([{ transform: 'scaleY(0.3)' }, { transform: 'none' }], { duration: 260 + i * 40, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })); }, []);
  const typed = Number(price) || 0;
  return (
    <Modal side open onClose={onClose} title={v.name} maxWidth="max-w-xl">
      <div className="num grid gap-6">
        <div className="grid items-center gap-6 sm:grid-cols-[190px_minmax(0,1fr)]">
          <div className="grid h-[180px] rounded-2xl bg-bg-card p-4 [align-items:end] [justify-items:center]"><Drawing v={v} className="h-[146px] max-w-full" /></div>
          <div className="min-w-0">
            <div className="text-[13px] text-ink-muted">{placeOf(v)}{n > 1 && `, ${n} exemplaires`}</div>
            <div className="font-display text-[34px] font-semibold leading-tight text-ink">{eur0(currentValue(v))}</div>
            <p className="text-[13.5px] text-ink-muted">{n > 1 && `${unitText(unit)} l’un. `}{gain === null ? 'Prix payé inconnu.' : <>Payé {eur0(paidTotal(v))}, soit <b className={`font-medium ${gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain >= 0 ? '+' : '−'}{eur0(Math.abs(gain))}</b></>}</p>
            {bars.length > 1 && (
              <div ref={chart} data-testid="historique-estimations" className="mt-3 flex h-[104px] items-end gap-2">
                {bars.map((b, i) => (
                  <div key={i} className="min-w-0 flex-1 text-center text-[12px] text-ink-muted" title={b.date ? `${b.paid ? 'Payé' : 'Prix'} ${unitText(b.value)}, ${monthYear(b.date)}` : undefined}>
                    <span className="block truncate text-ink">{fr(b.value, 0)}</span>
                    <i className="block origin-bottom rounded-[5px]" style={{ height: `${Math.max(3, (b.value / top) * 58)}px`, background: b.paid ? 'rgb(var(--line-strong))' : tintOf(familyOf(v)) }} />
                    <span className="mt-0.5 block truncate">{b.when}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {v.note && <p className="text-[13.5px] text-ink-muted">{v.note}</p>}
        <form className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(e) => { e.preventDefault(); if (typed > 0) onPrice(date || isoLocal(), typed); }}>
          <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">{n > 1 ? 'Prix d’un exemplaire (€)' : 'Prix aujourd’hui (€)'}</span>
            <DecimalInput autoFocus value={price} onFocus={(e) => e.target.select()} onChange={(e) => setPrice(e.target.value)} className="input-base num w-full text-right" /></label>
          <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Vu le</span>
            <input type="date" value={date} max={isoLocal()} onChange={(e) => setDate(e.target.value)} className="input-base w-full" /></label>
          <button disabled={!(typed > 0)} className="btn-primary col-span-2 disabled:opacity-40 sm:col-span-1">Enregistrer</button>
        </form>
        <div className="flex justify-between gap-3 border-t-[1.5px] border-line pt-3 text-[13.5px] font-semibold">
          <button type="button" onClick={onEdit} className="text-brand hover:underline">Modifier l’objet</button>
          <button type="button" onClick={onDelete} className="text-accent-red hover:underline">Supprimer</button>
        </div>
      </div>
    </Modal>
  );
}
