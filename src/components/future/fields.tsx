import { useState, type ReactNode } from 'react';
import Help from '@/components/analysis/Help';

export const toNum = (v: string) => { const n = Number(v.replace(/\s/g, '').replace(',', '.')); return v.trim() !== '' && Number.isFinite(n) ? Math.max(0, n) : undefined; };
export const str = (v?: number) => (v === undefined ? '' : String(v).replace('.', ','));

/** A question and its answer on one line, or the field to type it. */
export function Answer({ label, hint, help, value }: { /** Explained when the pointer is over the « ? ». */ help?: string; label: string; hint?: ReactNode; value: string }) {
  return (
    <div className="num flex items-center justify-between gap-4 border-b-[1.5px] border-line-soft py-2 last:border-0">
      <span className="text-[14px] text-ink">{label}{help && <Help text={help} />}{hint && <span className="block text-[12.5px] text-ink-muted">{hint}</span>}</span>
      <b className="shrink-0 text-[14px] font-medium text-ink">{value}</b>
    </div>
  );
}
export function NumberField({ label, hint, help, value, unit, onChange }: { label: string; hint?: ReactNode; help?: string; value: number | undefined; unit: string; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(str(value));
  return (
    <label className="flex items-center justify-between gap-4 border-b-[1.5px] border-line-soft py-2 last:border-0">
      <span className="text-[14px] text-ink">{label}{help && <Help text={help} />}{hint && <span className="block text-[12.5px] text-ink-muted">{hint}</span>}</span>
      <span className="relative w-40 shrink-0"><input inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); onChange(toNum(e.target.value)); }} className={`input-base num w-full text-right ${unit.length > 5 ? 'pr-[76px]' : 'pr-14'}`} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12.5px] text-ink-muted">{unit}</span></span>
    </label>
  );
}
export function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: { id: T; label: string }[]; value: T | undefined; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="border-b-[1.5px] border-line-soft py-2 last:border-0">
      <div className="text-[14px] text-ink">{label}</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}
            className={`num rounded-full border-[1.5px] px-3 py-1 text-[13px] ${value === o.id ? 'border-brand bg-brand font-medium text-on-brand' : 'border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover'}`}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
