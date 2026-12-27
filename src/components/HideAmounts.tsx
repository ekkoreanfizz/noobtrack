import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { HIDE_PLACES, useTheme, type HidePlace } from '@/theme';
import { currentUiZoom } from '@/uiZoom';

/** The eye of the menu: hides the amounts in one click, from any page. The arrow next to it chooses where. */
export default function HideAmounts() {
  const { appearance: { discreet, hideIn }, setAppearance } = useTheme();
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const arrow = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const Icon = discreet ? EyeOff : Eye;
  const open = !!at;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !arrow.current?.contains(t)) setAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAt(null); arrow.current?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);

  const toggleMenu = () => {
    if (at || !arrow.current) { setAt(null); return; }
    const z = currentUiZoom(), r = arrow.current.getBoundingClientRect();
    setAt({ left: (r.right + 10) / z, top: r.top / z });
  };
  // Choosing a place also hides the amounts: the result shows at once.
  const pick = (id: HidePlace) => setAppearance({ discreet: true, hideIn: HIDE_PLACES.map((p) => p.id).filter((p) => (p === id ? !hideIn.includes(p) : hideIn.includes(p))) });
  const where = hideIn.length === HIDE_PLACES.length ? 'dans toute l’appli' : `: ${HIDE_PLACES.filter((p) => hideIn.includes(p.id)).map((p) => p.label.toLowerCase()).join(', ')}`;

  return (
    <div className="-my-1 flex items-center gap-0.5">
      <button type="button" aria-pressed={discreet} aria-label="Cacher les montants" onClick={() => setAppearance({ discreet: !discreet })}
        title={discreet ? 'Montants cachés : clique pour les afficher' : `Cacher les montants ${where}`}
        className={`grid h-7 w-8 place-items-center rounded-[9px] transition ${discreet ? 'bg-[#fdfbf7] text-[rgb(var(--band-side))]' : 'text-white hover:bg-white/[0.16]'}`}><Icon size={16} /></button>
      <button ref={arrow} type="button" aria-label="Choisir où cacher les montants" aria-haspopup="true" aria-expanded={open} title="Choisir où cacher les montants" onClick={toggleMenu}
        className="grid h-7 w-5 place-items-center rounded-[7px] text-white transition hover:bg-white/[0.16]"><ChevronDown size={13} /></button>
      {at && createPortal(
        <div ref={box} role="group" aria-label="Où cacher les montants" style={at} className="fixed z-50 w-60 rounded-xl border border-line bg-bg-card p-1.5 text-sm text-ink shadow-xl">
          <div className="px-2.5 pb-1.5 pt-1 text-[12.5px] font-semibold text-ink-muted">Cacher les montants dans</div>
          {HIDE_PLACES.map((p) => {
            const on = hideIn.includes(p.id), last = on && hideIn.length === 1;
            return (
              <button key={p.id} type="button" role="checkbox" aria-checked={on} disabled={last} onClick={() => pick(p.id)} title={last ? 'Garde au moins un endroit' : undefined}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition enabled:hover:bg-bg-hover">
                <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                {p.label}
              </button>
            );
          })}
        </div>, document.body)}
    </div>
  );
}
