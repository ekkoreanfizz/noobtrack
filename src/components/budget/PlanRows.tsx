import GlideBox from '@/components/GlideBox';
import { Children, isValidElement, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { eur } from '@/format';
import { RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** One block of the planned amounts: title, total, its lines and « + Ajouter ». */
export function Section({ title, total, sub, onAdd, addLabel, empty, children }: { title: string; total: number; sub: string; onAdd: () => void; addLabel: string; empty: string; children: React.ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement), hasRows = rows.length > 0;
  return (
    <section className={`${DASH_FRAME} px-5 py-4`}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <span className="num font-semibold text-ink">{eur(total)}</span>
      </div>
      <p className="mt-0.5 mb-2 text-[12.5px] text-ink-muted">{sub}</p>
      {hasRows ? <GlideBox order={rows.map((r) => r.key).join()}>{rows.map((r) => <div key={r.key} data-glide={r.key ?? undefined}>{r}</div>)}</GlideBox> : <p className="border-t border-line py-3 text-sm text-ink-faint">{empty}</p>}
      <button onClick={onAdd} className="mt-2.5 text-[13px] font-semibold text-brand hover:underline" aria-label={addLabel}>+ Ajouter</button>
    </section>
  );
}

const NEW_CATEGORY = '__new__';

/** Category of an expense, with "+ Nouvelle catégorie…" to create one in place (kept for every month). */
export function CategorySelect({ value, options, onChange, onCreate }: { value: string; options: string[]; onChange: (v: string) => void; onCreate: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const list = options.includes(value) ? options : [value, ...options];
  if (draft !== null) {
    const save = () => {
      const name = draft.trim();
      if (name) {
        const same = options.find((o) => o.toLowerCase() === name.toLowerCase());
        if (!same) onCreate(name);
        onChange(same ?? name);
      }
      setDraft(null);
    };
    return (
      <input autoFocus aria-label="Nouvelle catégorie" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Nom de la catégorie" maxLength={30}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setDraft(null); }} onBlur={save}
        className="w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink" />
    );
  }
  return (
    <select aria-label="Catégorie" value={value} onChange={(e) => (e.target.value === NEW_CATEGORY ? setDraft('') : onChange(e.target.value))} className="max-w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted">
      {list.map((c) => <option key={c} value={c}>{c.replace(/^Autre (Fixe|Variable)$/, 'Autre')}</option>)}
      <option value={NEW_CATEGORY}>+ Nouvelle catégorie…</option>
    </select>
  );
}

export const selectCls = 'max-w-[150px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted';

export function Row({ name, placeholder, amount, note, warn, tag, locked, autoFocus, onName, onAmount, menu, unit = '€' }: {
  name: string; placeholder?: string; amount: number; note?: React.ReactNode; warn?: boolean; tag?: React.ReactNode; locked?: boolean; autoFocus?: boolean; unit?: string;
  onName?: (v: string) => void; onAmount?: (v: string) => void; menu?: { label: string; onClick: () => void; danger?: boolean }[];
}) {
  // Amount typed as text so that "12,5" works; saved as a number on each change.
  const [draft, setDraft] = useState(amount ? String(amount).replace('.', ',') : '');
  useEffect(() => {
    setDraft((d) => (Number(d.replace(',', '.')) === amount ? d : amount ? String(amount).replace('.', ',') : ''));
  }, [amount]);
  return (
    <div className="num grid grid-cols-[minmax(0,1fr)_116px_28px] items-center gap-x-2.5 gap-y-1 border-t border-line py-2 sm:grid-cols-[minmax(0,1fr)_auto_116px_28px] lg:grid-cols-[minmax(0,1fr)_116px_28px] xl:grid-cols-[minmax(0,1fr)_auto_116px_28px]">
      <div className="min-w-0">
        {locked ? <div className="truncate px-1 font-medium text-ink">{name}</div> : (
          <input value={name} onChange={(e) => onName?.(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label="Nom"
            className="w-full truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 font-medium text-ink hover:border-line focus:border-line focus:bg-bg-input focus:outline-none" />
        )}
        {note && <div className={`px-1 text-xs leading-snug ${warn ? 'text-accent-amber' : 'text-ink-muted'}`}>{note}</div>}
      </div>
      {/* Phone, and two narrow columns (1024–1280 px): the tag goes under the name; otherwise its own column. */}
      <div className={`col-start-1 row-start-2 px-1 sm:col-start-auto sm:row-start-auto sm:px-0 lg:col-start-1 lg:row-start-2 lg:px-1 xl:col-start-auto xl:row-start-auto xl:px-0 ${tag ? '' : 'hidden sm:block lg:hidden xl:block'}`}>{tag}</div>
      {locked ? (
        <span className="rounded-md bg-line-soft px-2.5 py-1.5 text-right text-ink">{eur(amount)}</span>
      ) : (
        <div className="relative">
          <input inputMode="decimal" value={draft} aria-label={`Montant ${name || ''}`.trim()} placeholder="0"
            onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setDraft(v); onAmount?.(v); }}
            className={`w-full rounded-md border border-line bg-bg-input py-1.5 pl-2 text-right text-ink focus:border-brand focus:outline-none ${unit.length > 1 ? 'pr-12' : 'pr-6'}`} />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted">{unit}</span>
        </div>
      )}
      {locked ? <span className="grid place-items-center text-ink-muted" title="Modifiable dans la page Immobilier"><Lock className="h-3.5 w-3.5" /></span>
        : menu ? <RowMenu label={`Plus d’actions pour ${name || 'cette ligne'}`} items={menu} /> : <span />}
    </div>
  );
}
