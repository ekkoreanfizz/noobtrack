import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { TitleEngine } from '@/titleChart/engine';
import { AVERAGES, type Average } from '@/titleChart/data';
import { MEANS } from '@/titleChart/palette';
import { SHOWN } from '@/titleChart/settings';

export function Seg<T extends string>({ items, value, onPick, label, titles, disabled }: { items: { id: T; label: string }[]; value: T; onPick: (id: T) => void; label: string; titles?: (id: T) => string; disabled?: (id: T) => boolean }) {
  return (
    <div role="group" aria-label={label} className="flex gap-0.5 rounded-[9px] bg-bg-hover p-[3px]">
      {items.map((x) => <button key={x.id} type="button" aria-pressed={x.id === value} title={titles?.(x.id)} disabled={disabled?.(x.id)} onClick={() => onPick(x.id)}
        className={`flex-1 whitespace-nowrap rounded-[7px] px-3 py-1 text-[13px] disabled:opacity-40 ${x.id === value ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{x.label}</button>)}
    </div>
  );
}

/** « Affichage »: candles or curve, price scale, averages, and what is drawn. Kept for every title. */
export default function ChartMenu({ e }: { e: TitleEngine }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null), { set } = e;
  useEffect(() => {
    if (!open) return;
    const close = (ev: MouseEvent) => { if (!ref.current?.contains(ev.target as Node)) setOpen(false); };
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', close); window.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', key, true); };
  }, [open]);
  const title = 'mb-1 mt-3 text-[12.5px] font-semibold text-ink-muted first:mt-0', box = (label: string, on: boolean, flip: () => void, color?: string) => (
    <label key={label} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-[13.5px] text-ink hover:bg-bg-hover"><input type="checkbox" checked={on} onChange={flip} className="accent-brand" />{label}{color && <i className="ml-auto h-0.5 w-4" style={{ background: color }} />}</label>
  );
  const mean = (a: Average) => e.setLook({ means: set.means.includes(a) ? set.means.filter((x) => x !== a) : [...set.means, a] });
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 rounded-[9px] border border-line px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover">Affichage <ChevronDown size={13} /></button>
      {open && (
        <div role="menu" aria-label="Affichage du graphique" className="absolute right-0 z-20 mt-1.5 max-h-[calc(60vh/var(--ui-zoom,1))] w-[320px] overflow-y-auto rounded-xl border border-line bg-bg-panel p-3 shadow-xl">
          <h4 className={title}>Cours</h4>
          <Seg label="Type de graphique" value={set.line ? 'c' : 'b'} items={[{ id: 'b', label: 'Bougies' }, { id: 'c', label: 'Courbe' }]} onPick={(v) => e.setLook({ line: v === 'c' })} />
          <h4 className={title}>Échelle des prix</h4>
          <Seg label="Échelle des prix" value={set.log ? 'log' : 'lin'} items={[{ id: 'lin', label: 'Linéaire' }, { id: 'log', label: 'Log' }]} onPick={(v) => e.setLook({ log: v === 'log' })} />
          <p className="mt-1 text-[12px] text-ink-muted">{'Linéaire : 10\u00a0€ ont toujours la même hauteur. Log : 10\u00a0% ont toujours la même hauteur.'}</p>
          <h4 className={title}>Sur le graphique</h4>
          {SHOWN.filter((x) => x.k !== 'moi' || e.hasOrders).map((x) => box(x.label, set.show[x.k], () => e.toggle(x.k)))}
          <h4 className={title}>Moyennes du cours</h4>
          {box(`${e.meanName('main')} (conseillée ici)`, set.means.includes('main'), () => mean('main'), e.c.ma)}
          {(['m20', 'm50', 'm200', 'm200w', 'm50m'] as const).map((a) => box(AVERAGES[a], set.means.includes(a), () => mean(a), MEANS[a]))}
        </div>
      )}
    </div>
  );
}
