import GlideBox from '@/components/GlideBox';
import { Children, isValidElement, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { eur } from '@/format';
import { RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** One block of the planned amounts: title, total, its lines and « + Ajouter ». */
export function Section({ title, total, sub, onAdd, addLabel, empty, color, ideas, onIdea, children }: { title: string; total: number; sub: string; onAdd: () => void; addLabel: string; empty: string; /** Same shade as in the drawing above. */ color: string; /** Usual lines, offered while the block is empty. */ ideas: string[]; onIdea: (name: string) => void; children: React.ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement), hasRows = rows.length > 0;
  return (
    <section className={`${DASH_FRAME} px-4 py-3.5`} style={{ borderTop: `4px solid ${color}` }}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold text-ink" title={sub}>{title}</h2>
        <span className="num font-semibold text-ink">{eur(total)}</span>
      </div>
      {hasRows ? <GlideBox order={rows.map((r) => r.key).join()}>{rows.map((r) => <div key={r.key} data-glide={r.key ?? undefined}>{r}</div>)}</GlideBox> : (
        <div className="flex flex-wrap gap-1.5 pt-3" aria-label={empty}>
          {ideas.map((n) => <button key={n} type="button" onClick={() => onIdea(n)} className="rounded-full border border-dashed border-line-strong/70 px-2.5 py-1 text-[13px] text-ink-muted hover:border-brand hover:text-brand">+ {n}</button>)}
        </div>
      )}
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
    <select aria-label="Catégorie" value={value} onChange={(e) => (e.target.value === NEW_CATEGORY ? setDraft('') : onChange(e.target.value))} className={selectCls}>
      {list.map((c) => <option key={c} value={c}>{c.replace(/^Autre (Fixe|Variable)$/, 'Autre')}</option>)}
      <option value={NEW_CATEGORY}>+ Nouvelle catégorie…</option>
    </select>
  );
}

export const selectCls = 'max-w-[120px] cursor-pointer rounded border border-transparent bg-transparent py-0 pl-0 text-xs text-ink-muted hover:border-line hover:text-ink';

export function Row({ name, placeholder, amount, note, warn, tag, tagLabel, locked, autoFocus, onName, onAmount, menu, unit = '€' }: {
  name: string; placeholder?: string; amount: number; note?: React.ReactNode; warn?: boolean; tag?: React.ReactNode; /** Menu line that shows the tag again. */ tagLabel?: string; locked?: boolean; autoFocus?: boolean; unit?: string;
  onName?: (v: string) => void; onAmount?: (v: string) => void; menu?: { label: string; onClick: () => void; danger?: boolean }[];
}) {
  // Kept to one line: the category (or type, account) shows while a line is being added, then from its menu.
  const [details, setDetails] = useState(!!autoFocus);
  // Amount typed as text so that "12,5" works; saved as a number on each change.
  const [draft, setDraft] = useState(amount ? String(amount).replace('.', ',') : '');
  useEffect(() => {
    setDraft((d) => (Number(d.replace(',', '.')) === amount ? d : amount ? String(amount).replace('.', ',') : ''));
  }, [amount]);
  return (
    <div className={`num grid items-center gap-x-1.5 border-b border-line py-1.5 text-[14px] ${unit.length > 1 ? 'grid-cols-[minmax(0,1fr)_116px_20px]' : 'grid-cols-[minmax(0,1fr)_88px_20px]'}`}>
      <div className="min-w-0">
        {locked ? <div className="px-1 font-medium leading-tight text-ink" title={typeof note === 'string' ? `${name}. ${note}` : name}>{name}</div> : (
          <input value={name} title={name} onChange={(e) => onName?.(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label="Nom"
            className="w-full truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 font-medium text-ink hover:border-line focus:border-line focus:bg-bg-input focus:outline-none" />
        )}
        </div>
      {note && !locked && <div className={`col-span-3 col-start-1 row-start-3 px-1 text-xs leading-snug ${warn ? 'text-accent-amber' : 'text-ink-muted'}`}>{note}</div>}
      {/* Phone, and two narrow columns (1024–1280 px): the tag goes under the name; otherwise its own column. */}
      <div className={`col-span-3 col-start-1 row-start-2 px-1 ${tag && details && !locked ? '' : 'hidden'}`}>{tag}</div>
      {locked ? (
        <span className="py-1 pr-1 text-right text-ink">{eur(amount)}</span>
      ) : (
        <div className="relative">
          <input inputMode="decimal" value={draft} aria-label={`Montant ${name || ''}`.trim()} placeholder="0"
            onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setDraft(v); onAmount?.(v); }}
            className={`w-full rounded-md border border-line bg-bg-input py-1 pl-2 text-right text-ink focus:border-brand focus:outline-none ${unit.length > 1 ? 'pr-12' : 'pr-6'}`} />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted">{unit}</span>
        </div>
      )}
      {locked ? <span className="grid place-items-center text-ink-muted" title="Se modifie dans la page Immobilier ou Crédits"><Lock className="h-3.5 w-3.5" /></span>
        : menu ? <RowMenu label={`Plus d’actions pour ${name || 'cette ligne'}`} items={tag && tagLabel ? [{ label: tagLabel, onClick: () => setDetails((d) => !d) }, ...menu] : menu} /> : <span />}
    </div>
  );
}
