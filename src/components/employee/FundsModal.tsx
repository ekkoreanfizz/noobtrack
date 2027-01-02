import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { EmployeeFund, EmployeePlan } from '@/types';
import { eur, isoLocal, uid } from '@/format';
import TickerSearch, { type PickedSecurity } from '@/components/TickerSearch';
import { fetchPriceByTicker } from '@/services/priceService';
import { ISIN_SHAPE } from '@/insurerQuotes';
import { DecimalInput, Modal } from '@/components/ui';
import { fundsTotal } from '@/employee';

type Row = { id: string; name: string; code: string; units: string; unitValue: string; symbol?: string; /** What was read for it: the day of its value, or why there is none. */ note?: string };
const toRow = (f: EmployeeFund): Row => ({ id: f.id, name: f.name, code: f.code ?? '', units: String(f.units), unitValue: String(f.unitValue), symbol: f.symbol });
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
  const latest = useRef(rows); latest.current = rows;
  /** Reads the unit value of a found fund (and its name when the row has none). */
  const readValue = async (id: string, f: PickedSecurity) => {
    patch(id, { note: 'Lecture de la valeur…' });
    const q = await fetchPriceByTicker(f.symbol).catch(() => null);
    if (!q?.price) { patch(id, { symbol: f.symbol, note: 'Valeur de la part pas trouvée : recopie-la de ton relevé.' }); return; }
    const day = q.marketTime ? isoLocal(new Date(q.marketTime)) : null;
    patch(id, { symbol: f.symbol, unitValue: String(+q.price.toFixed(4)), note: day ? `Valeur du ${day.split('-').reverse().join('/')}` : 'Dernière valeur connue' });
    if (day && day <= todayIso) setDate(day);
  };
  const add = (f: PickedSecurity) => {
    const row = latest.current.find((r) => !r.name.trim() && !r.code.trim() && !r.units.trim()) ?? empty();
    const next = { ...row, name: f.name, code: f.isin ?? '' };
    setRows((rs) => (rs.some((r) => r.id === row.id) ? rs.map((r) => (r.id === row.id ? next : r)) : [...rs, next]));
    void readValue(row.id, f);
  };
  /** An ISIN typed in the « Code » column is looked up too. */
  const typedCode = async (id: string, v: string) => {
    patch(id, { code: v, symbol: undefined, note: undefined });
    const isin = v.trim().toUpperCase();
    if (!ISIN_SHAPE.test(isin)) return;
    patch(id, { note: 'Recherche du fonds…' });
    const found = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: isin }) })
      .then((r) => r.json()).then((j) => (j?.results as PickedSecurity[] | undefined)?.find((x) => x.type === 'Fonds')).catch(() => undefined);
    const row = latest.current.find((r) => r.id === id);
    if (!row || row.code.trim().toUpperCase() !== isin) return; // changed meanwhile
    if (!found) { patch(id, { note: 'Fonds pas trouvé avec ce code : recopie son nom et sa valeur.' }); return; }
    if (!row.name.trim()) patch(id, { name: found.name });
    await readValue(id, found);
  };
  const known = rows.filter((r) => r.symbol);
  const save = () => {
    for (const r of filled) {
      if (!r.name.trim()) { setError('Donne un nom à chaque fonds.'); return; }
      if (!(num(r.units) >= 0) || !(num(r.unitValue) > 0)) { setError(`Vérifie le nombre de parts et la valeur de la part de « ${r.name.trim()} ».`); return; }
    }
    onSave(filled.map((r) => ({ id: r.id, name: r.name.trim(), ...(r.code.trim() ? { code: r.code.trim() } : {}), ...(r.symbol ? { symbol: r.symbol } : {}), units: num(r.units), unitValue: num(r.unitValue) })), date || todayIso);
  };
  const cell = 'input-base w-full';
  return (
    <Modal side open onClose={onClose} title={`${plan.name} · tes fonds`} maxWidth="max-w-3xl">
      <div className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-muted">Cherche chaque fonds par son code ISIN ou son nom : l’appli remplit la valeur de la part. Il te reste à recopier ton nombre de parts. Le solde du plan devient leur total.</p>
        <TickerSearch fundsOnly held={[]} onPick={add} placeholder="Code ISIN ou nom du fonds (ex. QS0009083344)" />
        <div className="grid grid-cols-[minmax(0,1fr)_148px_88px_104px_96px_28px] gap-2 text-[12px] text-ink-muted">
          <span>Fonds</span><span>Code ISIN</span><span className="text-right">Parts</span><span className="text-right">Valeur d’une part</span><span className="text-right">Montant</span><span />
        </div>
        {rows.map((r) => (
          <div key={r.id} className="num grid grid-cols-[minmax(0,1fr)_148px_88px_104px_96px_28px] items-center gap-2">
            <input aria-label="Nom du fonds" value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} placeholder="Ex. Amundi Actions Monde" className={cell} />
            <input aria-label="Code du fonds" value={r.code} onChange={(e) => void typedCode(r.id, e.target.value)} placeholder="ISIN…" className={cell} />
            <DecimalInput aria-label="Nombre de parts" value={r.units} onChange={(e) => patch(r.id, { units: e.target.value })} placeholder="0" className={`${cell} text-right`} />
            <DecimalInput aria-label="Valeur d’une part" value={r.unitValue} onChange={(e) => patch(r.id, { unitValue: e.target.value })} placeholder="0" className={`${cell} text-right`} />
            <span className="text-right text-sm font-medium text-ink">{(num(r.units) || 0) * (num(r.unitValue) || 0) > 0 ? eur((num(r.units) || 0) * (num(r.unitValue) || 0)) : '—'}</span>
            <button type="button" aria-label="Retirer ce fonds" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.id !== r.id) : [empty()]))} className="grid h-7 w-7 place-items-center rounded-md text-ink-faint hover:bg-bg-hover hover:text-accent-red"><Trash2 size={14} /></button>
            {r.note && <span role="status" className="col-span-full -mt-1 text-xs text-ink-muted">{r.note}</span>}
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" onClick={() => setRows((rs) => [...rs, empty()])} className="text-[13px] font-medium text-brand hover:underline">+ Ajouter un fonds à la main</button>
          {known.length > 0 && <button type="button" onClick={() => known.forEach((r) => void readValue(r.id, { symbol: r.symbol!, name: r.name }))} className="text-[13px] font-medium text-brand hover:underline">Relire les dernières valeurs</button>}
        </div>
        <div className="num flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
          <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Valeurs au</span>
            <input type="date" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} className="input-base" /></label>
          <div className="text-right"><div className="text-[12.5px] text-ink-muted">Nouveau solde du plan</div><div className="font-display text-[20px] font-semibold text-ink">{eur(total)}</div></div>
        </div>
        {error && <p className="text-sm text-accent-red">{error}</p>}
        <div className="win-foot justify-end"><button onClick={onClose} className="btn-ghost">Annuler</button><button onClick={save} className="btn-primary">Enregistrer</button></div>
      </div>
    </Modal>
  );
}
