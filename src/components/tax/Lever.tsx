import type { ReactNode } from 'react';
import { eur0 } from '@/format';
import Help from '@/components/tax/Help';

/** One way to lower the tax: amount paid, cap, saving and real cost. */
export default function Lever({ title, help, desc, value, onChange, fill, capText, save, real, extra }: {
  title: string; help: string; desc: string; value: string; onChange: (v: string) => void; cap: number; fill: number; capText: string; save: number; real: number; extra?: ReactNode;
}) {
  return (
    <div className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-semibold text-ink">{title}<Help text={help} /></div>
      <div className="mt-0.5 min-h-[36px] text-[12.5px] text-ink-muted">{desc}</div>
      <div className="relative mt-2.5">
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-label={`Montant versé : ${title}`} className="input-base num w-full pr-20 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€ versés</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded bg-line-soft"><div className="h-1.5 rounded bg-brand" style={{ width: `${Math.min(100, Math.max(0, fill * 100))}%` }} /></div>
      <div className="num mt-1 text-xs text-ink-muted">{capText}</div>
      {extra}
      <div className="num mt-3 flex justify-between border-t border-line pt-2.5 text-[13.5px]"><span className="text-ink-muted">Économie d’impôt</span><span className="font-semibold text-ink">{eur0(save)}</span></div>
      <div className="num mt-1 flex justify-between text-[13.5px]"><span className="text-ink-muted">Ce que ça te coûte vraiment</span><span className="font-semibold text-ink">{eur0(real)}</span></div>
    </div>
  );
}
