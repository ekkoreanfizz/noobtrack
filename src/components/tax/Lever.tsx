import type { ReactNode } from 'react';
import { eur0 } from '@/format';
import Help from '@/components/tax/Help';

/** What it saves, or why it saves nothing. */
const Saved = ({ save, none }: { save: number; none?: string }) => (
  <div className="mt-auto pt-3">
    <div className="num border-t border-line pt-3 text-[13.5px]">
      {none ? <p className="text-ink">{none}</p> : <div className="flex justify-between"><span className="text-ink-muted">Économie d’impôt</span><span className="font-medium text-ink">{eur0(save)}</span></div>}
    </div>
  </div>
);

/** One way to lower the tax: amount paid, cap and saving. */
export default function Lever({ title, help, desc, value, onChange, fill, capText, save, none, extra }: {
  title: string; help: string; desc: string; value: string; onChange: (v: string) => void; cap: number; fill: number; capText: string; save: number; /** Said instead of the saving when there is nothing to save. */ none?: string; extra?: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-medium text-ink">{title}<Help text={help} /></div>
      {desc && <div className="mt-0.5 text-[12.5px] text-ink-muted">{desc}</div>}
      <div className="relative mt-3">
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-label={`Montant versé : ${title}`} className="input-base num w-full pr-20 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€ versés</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded bg-line-soft"><div className="h-1.5 rounded bg-brand" style={{ width: `${Math.min(100, Math.max(0, fill * 100))}%` }} /></div>
      <div className="num mt-1 text-xs text-ink-muted">{capText}</div>
      {extra}
      <Saved save={save} none={none} />
    </div>
  );
}

/** The gifts, both kinds in one card. */
export function Gifts({ rows, save, none }: { rows: { label: string; /** Name read aloud. */ name: string; help: string; value: string; onChange: (v: string) => void; cap: string }[]; save: number; none?: string }) {
  return (
    <div className="flex flex-col rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-medium text-ink">Dons</div>
      {rows.map((r) => (
        <div key={r.label} className="mt-3 grid grid-cols-[minmax(0,1fr)_170px] items-center gap-4">
          <div>
            <div className="text-[13.5px] text-ink">{r.label}<Help text={r.help} /></div>
            <div className="num text-xs text-ink-muted">{r.cap}</div>
          </div>
          <div className="relative">
            <input inputMode="decimal" value={r.value} onChange={(e) => r.onChange(e.target.value)} placeholder="0" aria-label={`Montant versé : ${r.name}`} className="input-base num w-full pr-20 text-right" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€ versés</span>
          </div>
        </div>
      ))}
      <Saved save={save} none={none} />
    </div>
  );
}
