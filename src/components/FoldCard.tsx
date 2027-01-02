import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { unfold } from '@/motion';
import { useLocalStorage } from '@/useLocalStorage';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** A card kept on one line (its title and what matters most) until it is opened; the choice is kept from one visit to the next. */
export default function FoldCard({ id, title, summary, half, children }: {
  id: string; title: string; summary: ReactNode; children: ReactNode;
  /** In a grid of two columns: half of the line while folded, the whole line once opened. */
  half?: boolean;
}) {
  const [open, setOpen] = useLocalStorage<Record<string, boolean>>('noobtrack-cartes-ouvertes', {});
  const on = !!open[id], body = useId();
  const box = useRef<HTMLDivElement>(null), clicked = useRef(false);
  const save = () => setOpen((o) => ({ ...o, [id]: !on }));
  // Opened by a click: the content unfolds. Closed: it folds up first, then goes away.
  const flip = () => { if (on && box.current) unfold(box.current, false, save); else { clicked.current = true; save(); } };
  useLayoutEffect(() => { if (on && clicked.current && box.current) unfold(box.current, true); clicked.current = false; }, [on]);
  return (
    <section className={`${DASH_FRAME} ${half && !on ? '' : 'col-span-full'}`} data-open={on} aria-label={title}>
      {/* The title is the button; it covers the whole line. */}
      <div className="relative flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-2xl px-6 py-4 hover:bg-bg-hover/50">
        <h2 className="shrink-0 text-[15px] font-semibold text-ink"><button type="button" aria-expanded={on} aria-controls={on ? body : undefined} onClick={flip} className="text-left after:absolute after:inset-0 after:rounded-2xl">{title}</button></h2>
        <span className="fold-summary num text-[13px] text-ink-muted">{summary}</span>
        <span aria-hidden="true" className="ml-auto inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-brand">{on ? 'Replier' : 'Voir'}<ChevronDown size={14} className={`transition-transform ${on ? 'rotate-180' : ''}`} /></span>
      </div>
      {on && <div ref={box} id={body} className="border-t border-line px-6 py-4">{children}</div>}
    </section>
  );
}
