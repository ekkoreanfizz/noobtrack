import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AVERAGES } from '@/titleChart/data';
import type { TitleEngine } from '@/titleChart/engine';
import { MEANS } from '@/titleChart/palette';
import { unitOf } from '@/titleChart/text';

/** The averages of the price behind one button, which shows the colour of those that are on. */
export default function MeansMenu({ e }: { e: TitleEngine }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (ev: PointerEvent) => { if (!box.current?.contains(ev.target as Node)) setOpen(false); };
    /* Escape closes the list only: heard before the window that holds the sheet. */
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', key, true); };
  }, [open]);
  const on = AVERAGES.filter((n) => !e.lacks(n) && e.set.means.includes(n)), word = unitOf(e.unit).word;
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} title={on.length ? `Moyennes affichées : ${on.map((n) => `M${n}`).join(', ')}` : 'Aucune moyenne affichée'} className="inline-flex items-center gap-1.5 rounded-[9px] border border-line px-3 py-1.5 text-[13px] text-ink hover:bg-bg-hover">
        Moyennes{on.map((n) => <i key={n} aria-hidden="true" className="h-[3px] w-3 rounded" style={{ background: MEANS[n] }} />)}<ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
      </button>
      {open && <div role="group" aria-label="Moyennes du cours" className="absolute left-0 top-full z-[7] mt-1 w-[230px] rounded-[10px] border border-line bg-bg-card p-1 shadow-xl">
        {AVERAGES.map((n) => { const no = e.lacks(n), shown = on.includes(n); return (
          <button key={n} type="button" aria-label={`M${n}`} aria-pressed={shown} disabled={no} onClick={() => e.toggleMean(n)} title={no ? `Il faut ${n} bougies pour la calculer, ce titre en a ${e.rows.length}` : `Moyenne des ${n} dernières bougies (1 bougie = 1 ${word})`}
            className="num flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink enabled:hover:bg-bg-hover disabled:opacity-40">
            <i className="h-[3px] w-4 rounded" style={{ background: MEANS[n] }} /><span className="flex-1">{n} bougies</span>{shown && <b aria-hidden="true" className="text-gain">✓</b>}
          </button>
        ); })}
      </div>}
    </div>
  );
}
