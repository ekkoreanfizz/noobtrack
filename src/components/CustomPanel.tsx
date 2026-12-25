import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, X } from 'lucide-react';
import { calm } from '@/motion';
import { useSoftExit } from '@/useSoftExit';
import { currentUiZoom } from '@/uiZoom';
import type { CardWidth } from '@/components/DashboardLayout';

const WIDTHS: { key: CardWidth; name: string }[] = [{ key: 'half', name: 'la moitié de la ligne' }, { key: 'full', name: 'toute la ligne' }];

/** `width`: absent on a page whose cards all take the whole line. */
export interface PanelCard { id: string; label: string; on: boolean; width?: CardWidth }
interface Drag { id: string; from: number; to: number; dy: number; row: number; drop: boolean }

/**
 * « Personnaliser »: every card of the page on one line, in a column beside the page. A line is dragged to
 * change the order, its switch shows or hides the card, and the page follows at once.
 */
export default function CustomPanel({ cards, onOrder, onToggle, onWidth, onFind, onReset, onUndo, onDone }: {
  cards: PanelCard[]; onOrder: (ids: string[], moved: string) => void; onToggle: (id: string) => void; onWidth: (id: string, width: CardWidth) => void; onFind: (id: string) => void;
  /** Absent when there is nothing to put back. */
  onReset?: () => void; onUndo?: () => void; onDone: () => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<{ y: number; id: string; from: number; row: number } | null>(null);
  const panel = useSoftExit<HTMLElement>(), moved = useRef(false);
  const ids = cards.map((c) => c.id);

  // The page makes room for the column.
  useEffect(() => {
    document.documentElement.dataset.perso = '';
    if (!calm()) panel.current?.animate([{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    return () => { delete document.documentElement.dataset.perso; };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role=dialog][aria-modal=true]')) onDone(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const place = (id: string, to: number) => { const next = ids.filter((x) => x !== id); next.splice(to, 0, id); return next; };
  const down = (e: PointerEvent<HTMLLIElement>, id: string, from: number) => {
    const on = e.target as Element;
    moved.current = false;
    // With a finger, only the handle drags: the rest of the line scrolls the list.
    if (e.button !== 0 || drag || on.closest('[role=switch],[role=radio]') || (e.pointerType === 'touch' && !on.closest('[data-grip]'))) return;
    start.current = { y: e.clientY, id, from, row: e.currentTarget.offsetHeight };
  };
  const move = (e: PointerEvent<HTMLLIElement>) => {
    const s = start.current;
    if (!s) return;
    const dy = (e.clientY - s.y) / currentUiZoom();
    if (!moved.current) {
      if (Math.abs(dy) < 4) return;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const y = Math.max(-s.from * s.row, Math.min((ids.length - 1 - s.from) * s.row, dy));
    setDrag({ id: s.id, from: s.from, row: s.row, dy: y, to: s.from + Math.round(y / s.row), drop: false });
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!s || !drag) return;
    // The line settles in its slot, then the page follows.
    setDrag({ ...drag, dy: (drag.to - drag.from) * drag.row, drop: true });
    window.setTimeout(() => { setDrag(null); if (drag.to !== drag.from) onOrder(place(drag.id, drag.to), drag.id); }, calm() ? 0 : 150);
  };
  const shift = (id: string, k: number): string | undefined => {
    if (!drag) return undefined;
    if (id === drag.id) return `translateY(${drag.dy}px)`;
    if (drag.from < k && k <= drag.to) return `translateY(${-drag.row}px)`;
    if (drag.to <= k && k < drag.from) return `translateY(${drag.row}px)`;
    return 'translateY(0)';
  };

  return createPortal(
    <aside ref={panel} aria-label="Personnaliser la page" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[60%] flex-col overflow-hidden border-[1.5px] border-line-strong/60 bg-bg-panel shadow-[0_8px_32px_rgb(43_33_24/0.22)] max-lg:rounded-t-2xl lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-4 lg:max-h-none lg:w-[316px] lg:rounded-2xl">
      <header className="flex items-center justify-between bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_100%)] px-4 py-3 text-white">
        <h2 className="text-[15px] font-semibold">Personnaliser</h2>
        <button type="button" onClick={onDone} aria-label="Fermer" className="grid h-7 w-7 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"><X className="h-4 w-4" /></button>
      </header>
      <p className="px-4 pb-2 pt-3 text-[12.5px] leading-snug text-ink-muted">Fais glisser une carte pour la déplacer. L’interrupteur l’affiche ou la masque.{cards.some((c) => c.width) && ' Les deux cadres choisissent sa largeur : la moitié ou toute la ligne.'}</p>
      <ul className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-2">
        {cards.map((c, k) => {
          const held = drag?.id === c.id;
          return (
            <li key={c.id} data-row={c.id} onPointerDown={(e) => down(e, c.id, k)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              style={{ transform: shift(c.id, k), transition: drag && (!held || drag.drop) ? 'transform 150ms ease-out' : undefined }}
              className={`relative select-none py-[3px] ${held ? 'z-10' : ''}`}>
              <div className={`flex items-center gap-1.5 rounded-xl border-[1.5px] bg-bg-card py-1.5 pl-1.5 pr-2.5 transition-[box-shadow,border-color,scale] ${held ? 'scale-[1.02] cursor-grabbing border-brand shadow-lg' : 'cursor-grab border-line hover:border-line-strong'}`}>
                <button type="button" data-grip aria-label={`Déplacer ${c.label}`} title="Fais glisser, ou utilise les flèches haut et bas du clavier"
                  onKeyDown={(e) => { const to = k + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0); if (to === k) return; e.preventDefault(); if (to >= 0 && to < ids.length) onOrder(place(c.id, to), c.id); }}
                  className="grid h-7 w-6 shrink-0 cursor-[inherit] touch-none place-items-center rounded-md text-ink-muted"><GripVertical size={16} /></button>
                <button type="button" disabled={!c.on} onClick={() => { if (!moved.current) onFind(c.id); }} title={c.on ? 'Voir cette carte dans la page' : undefined}
                  className={`min-w-0 flex-1 cursor-[inherit] text-left leading-tight text-[13.5px] font-medium ${c.on ? 'text-ink' : 'text-ink-muted'}`}>{c.label}</button>
                {c.width && c.on && (
                  <span role="radiogroup" aria-label={`Largeur de ${c.label}`} className="flex shrink-0 gap-0.5 rounded-md bg-bg-hover p-0.5">
                    {WIDTHS.map((w) => (
                      <button key={w.key} type="button" role="radio" aria-checked={c.width === w.key} aria-label={`${c.label} : ${w.name}`} title={w.key === 'half' ? 'La moitié de la ligne, à côté d’une autre carte de la même taille' : 'Toute la ligne'} onClick={() => onWidth(c.id, w.key)}
                        className={`grid h-[22px] w-[26px] cursor-pointer place-items-center rounded ${c.width === w.key ? 'bg-bg-card shadow-sm' : ''}`}>
                        <span className={`flex h-[11px] w-[17px] overflow-hidden rounded-[2.5px] border-[1.5px] ${c.width === w.key ? 'border-brand' : 'border-ink-muted/60'}`}><i className={`h-full ${w.key === 'half' ? 'w-1/2' : 'w-full'} ${c.width === w.key ? 'bg-brand' : 'bg-ink-muted/45'}`} /></span>
                      </button>
                    ))}
                  </span>
                )}
                <button type="button" role="switch" aria-checked={c.on} aria-label={`Afficher ${c.label}`} title={c.on ? 'Masquer cette carte' : 'Afficher cette carte'} onClick={() => onToggle(c.id)}
                  className={`relative h-[22px] w-[38px] shrink-0 cursor-pointer rounded-full transition-colors ${c.on ? 'bg-brand' : 'bg-line-strong'}`}>
                  <span className={`absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-white shadow transition-transform ${c.on ? 'translate-x-4' : ''}`} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
        <span className="flex gap-3 text-[12.5px] font-semibold text-brand">
          {onUndo && <button type="button" onClick={onUndo} className="hover:underline" title="Revenir à la page telle qu’elle était en ouvrant ce panneau">Annuler</button>}
          {onReset && <button type="button" onClick={onReset} className="hover:underline" title="Les cartes d’origine, dans leur ordre">Ordre d’origine</button>}
        </span>
        <button type="button" onClick={onDone} className="btn-primary px-4 py-1.5 text-[13px]">Terminer</button>
      </footer>
    </aside>, document.body);
}
