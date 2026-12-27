import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** A small detail (moves, history, sales) opened in the page, under what was clicked: the rest of the page stays in view. */
export default function InPlace({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  /* Opened under the fold: the page goes down just enough to show it, also when a part of it arrives a moment later. */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    seen.observe(el);
    const stop = window.setTimeout(() => seen.disconnect(), 2000);
    return () => { window.clearTimeout(stop); seen.disconnect(); };
  }, [label]);
  /* Escape closes it, unless a menu or a window is open over the page. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog], [role=menu]')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section ref={box} aria-label={label} className="relative scroll-my-4 rounded-2xl border-[1.5px] border-brand bg-bg-card py-4 pl-5 pr-12">
      <button type="button" onClick={onClose} aria-label="Fermer" title="Fermer (Échap)" className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full text-ink-muted hover:bg-bg-hover hover:text-ink"><X size={16} /></button>
      {children}
    </section>
  );
}
