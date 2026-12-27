import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { EmployeeFund, EmployeePlan } from '@/types';
import { eur, uid } from '@/format';
import { DecimalInput, Modal } from '@/components/ui';
import { fundsTotal } from '@/employee';

type Row = { id: string; name: string; code: string; units: string; unitValue: string };
const toRow = (f: EmployeeFund): Row => ({ id: f.id, name: f.name, code: f.code ?? '', units: String(f.units), unitValue: String(f.unitValue) });
const empty = (): Row => ({ id: uid(), name: '', code: '', units: '', unitValue: '' });
const num = (v: string) => (v.trim() === '' ? NaN : Number(v));

/** « Tes fonds » of a plan: one row per fund (name, code, units, value of one unit), typed from the statement. Saving sets the balance to their total. */
export default function FundsModal({ plan, todayIso, onSave, onClose }: {
  plan: EmployeePlan; todayIso: string; onSave: (funds: EmployeeFund[], date: string) => void; onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(plan.funds?.length ? plan.funds.map(toRow) : [empty()]);
  const [date, setDate] = useState(todayIso);
  const [error, setError] = useState<string | null>(null);
  const filled = rows.filter((r) => r.name.trim() || r.units.trim() || r.unitValue.trim());
  const total = fundsTotal(filled.map((r) => ({ units: num(r.units) || 0, unitValue: num(r.unitValue) || 0 })));
  const patch = (id: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const save = () => {
    for (const r of filled) {
      if (!r.name.trim()) { setError('Donne un nom à chaque fonds.'); return; }
      if (!(num(r.units) >= 0) || !(num(r.unitValue) > 0)) { setError(`Vérifie le nombre de parts et la valeur de la part de « ${r.name.trim()} ».`); return; }
    }
    onSave(filled.map((r) => ({ id: r.id, name: r.name.trim(), ...(r.code.trim() ? { code: r.code.trim() } : {}), units: num(r.units), unitValue: num(r.unitValue) })), date || todayIso);
  };
  const cell = 'input-base w-full';
  return (
    <Modal side open onClose={onClose} title={`${plan.name} · tes fonds`} maxWidth="max-w-3xl">
      <div className="flex flex-col gap-3.5">
        <p className="text-[13px] text-ink-muted">Recopie les fonds de ton relevé : le nombre de parts et la valeur d’une part. Le solde du plan devient leur total.</p>
        <div className="grid grid-cols-[minmax(0,1fr)_120px_100px_110px_96px_28px] gap-2 text-[12px] text-ink-muted">
          <span>Fonds</span><span>Code (facultatif)</span><span className="text-right">Parts</span><span className="text-right">Valeur d’une part</span><span className="text-right">Montant</span><span />
        </div>
        {rows.map((r) => (
          <div key={r.id} className="num grid grid-cols-[minmax(0,1fr)_120px_100px_110px_96px_28px] items-center gap-2">
            <input aria-label="Nom du fonds" value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} placeholder="Ex. Amundi Actions Monde" className={cell} />
            <input aria-label="Code du fonds" value={r.code} onChange={(e) => patch(r.id, { code: e.target.value })} placeholder="ISIN…" className={cell} />
            <DecimalInput aria-label="Nombre de parts" value={r.units} onChange={(e) => patch(r.id, { units: e.target.value })} placeholder="0" className={`${cell} text-right`} />
            <DecimalInput aria-label="Valeur d’une part" value={r.unitValue} onChange={(e) => patch(r.id, { unitValue: e.target.value })} placeholder="0" className={`${cell} text-right`} />
            <span className="text-right text-sm font-semibold text-ink">{(num(r.units) || 0) * (num(r.unitValue) || 0) > 0 ? eur((num(r.units) || 0) * (num(r.unitValue) || 0)) : '—'}</span>
            <button type="button" aria-label="Retirer ce fonds" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.id !== r.id) : [empty()]))} className="grid h-7 w-7 place-items-center rounded-md text-ink-faint hover:bg-bg-hover hover:text-accent-red"><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" onClick={() => setRows((rs) => [...rs, empty()])} className="self-start text-[13px] font-semibold text-brand hover:underline">+ Ajouter un fonds</button>
        <div className="num flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Valeurs du relevé au</span>
            <input type="date" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} className="input-base" /></label>
          <div className="text-right"><div className="text-[12.5px] text-ink-muted">Nouveau solde du plan</div><div className="font-display text-[20px] font-semibold text-ink">{eur(total)}</div></div>
        </div>
        {error && <p className="text-sm text-accent-red">{error}</p>}
        <div className="win-foot justify-end"><button onClick={onClose} className="btn-ghost">Annuler</button><button onClick={save} className="btn-primary">Enregistrer</button></div>
      </div>
    </Modal>
  );
}
