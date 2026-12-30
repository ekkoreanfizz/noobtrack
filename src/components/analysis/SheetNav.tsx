import { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** The titles the sheet was opened from, in the order of the page: ‹ and › walk through them. */
type Titles = { id: string; name: string; day?: number | null }[];
export interface SheetList { /** Several lists to choose from, in the panel beside the sheet. */ groups?: { id: string; label: string; items: Titles }[]; /** `day`: today's change in %, for the list beside the sheet. */ items: { id: string; name: string; day?: number | null }[]; at: string; /** Name of that list when it isn't « Tes titres ». */ title?: string; go: (id: string) => void }

const button = 'grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20';
/** The keys belong to a field being typed in, or to a tab or a choice that already moves with them. */
const busy = 'input, textarea, select, [contenteditable], [role=radiogroup], [role=listbox], [role=slider]';

export default function SheetNav({ items, at, go }: SheetList) {
  const i = items.findIndex((x) => x.id === at), n = items.length;
  const prev = items[(i - 1 + n) % n], next = items[(i + 1) % n], off = i < 0 || n < 2;
  useEffect(() => {
    if (off) return;
    const onKey = (k: KeyboardEvent) => {
      if (k.defaultPrevented || k.ctrlKey || k.metaKey || k.altKey || k.shiftKey || (k.target as HTMLElement | null)?.closest?.(busy)) return;
      if (k.key === 'ArrowLeft') go(prev.id); else if (k.key === 'ArrowRight') go(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (off) return null;
  return (
    <div role="group" aria-label="Changer de titre" className="flex items-center gap-2">
      <button type="button" onClick={() => go(prev.id)} aria-label={`Titre précédent : ${prev.name}`} title={`${prev.name} (flèche gauche du clavier)`} className={button}><ChevronLeft className="h-4 w-4" /></button>
      <span className="num text-[12.5px] text-white/80">{i + 1} / {n}</span>
      <button type="button" onClick={() => go(next.id)} aria-label={`Titre suivant : ${next.name}`} title={`${next.name} (flèche droite du clavier)`} className={button}><ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}
