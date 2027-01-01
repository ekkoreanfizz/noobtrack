import { currentUiZoom } from '@/uiZoom';
import { useSoftExit } from '@/useSoftExit';
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';

type ModalProps = { /** Over the page but beside the menu, which stays in use: the sheet of a title. */ page?: boolean; /** On the right of a page that stays sharp: everything that is filled in or compared. */ side?: boolean; /** Name of the window when its title changes. */ label?: string; onClose: () => void; title: string; children: ReactNode; maxWidth?: string; right?: ReactNode; /** A second line under the title, buttons at its side, and a window as tall as the screen allows (sheet of a title). */ sub?: ReactNode; actions?: ReactNode; tall?: boolean; /** Before « Retour ». */ lead?: ReactNode; /** The column of titles stays on the left (`page`). */ column?: boolean };

export function Modal({ open, ...rest }: ModalProps & { open: boolean }) {
  return open ? <ModalBox {...rest} /> : null;
}

/** Mounted only while the window is open, so that it can also leave softly. */
function ModalBox({ onClose, title, children, maxWidth = 'max-w-lg', right, sub, actions, tall, side, page, label, lead, column }: ModalProps) {
  const box = useSoftExit<HTMLDivElement>(side ? 0 : undefined);
  const typed = useRef(false); // a click on the page must not lose what was typed
  useEffect(() => {
    // A window opened on top of this one closes first.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || [...document.querySelectorAll('[role=dialog][aria-modal=true]')].pop() !== box.current?.querySelector('[role=dialog]')) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, box]);
  /* The menu is in use beside a sheet: a choice in it leaves the sheet, even for the page already open. */
  useEffect(() => {
    if (!page) return;
    const out = (e: MouseEvent) => { if ((e.target as Element).closest?.('aside nav button')) onClose(); };
    document.addEventListener('click', out);
    return () => document.removeEventListener('click', out);
  }, [page, onClose]);
  useEffect(() => {
    if (side || page) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [side, page]);

  const band = 'sticky top-0 z-10 flex items-center justify-between gap-3 bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_100%)] px-6 text-white', body = tall || page ? 'px-4 pb-4 pt-3' : 'p-6';
  if (page) return (
    <div ref={box} className={`fixed inset-y-0 left-0 right-0 z-40 ${column ? 'md:left-[540px]' : 'md:left-60'}`}>
      <div role="dialog" aria-label={label ?? title} aria-modal="true" className="h-full overflow-y-auto bg-bg-base animate-[fadeIn_0.15s_ease-out]">
        <header className={`${band} py-2`}>
          <div className="flex min-w-0 items-center gap-4">
            {lead}<button onClick={onClose} aria-label="Fermer" title="Revenir à la page (Échap)" className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-medium text-white transition hover:bg-white/20"><ArrowLeft className="h-4 w-4" />Retour</button>
            <div className="min-w-0"><h2 className="truncate text-[15px] font-semibold">{title}</h2>{sub && <div className="num truncate text-[12.5px] text-white/75">{sub}</div>}</div>
          </div>
          <div className="flex shrink-0 items-center gap-4">{actions}{right}</div>
        </header>
        <div className={body}>{children}</div>
      </div>
    </div>
  );
  return (
    <div ref={box} className={`fixed inset-0 z-50 flex ${side ? 'side-sheet justify-end' : 'items-center justify-center p-4'}`}>
      <div className={`absolute inset-0 ${side ? '' : 'bg-ink/40 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]'}`} onClick={() => { if (!side || !typed.current) onClose(); }}
        onWheel={(e) => { if (side) document.getElementById('main-scroll')?.scrollBy(0, e.deltaY); }} />
      <div role="dialog" aria-modal="true" aria-label={label ?? title} onInput={() => { typed.current = true; }}
        className={`relative w-full ${maxWidth} overflow-y-auto bg-bg-panel ${side ? 'h-full border-l-[1.5px] border-[rgb(var(--band-1))] shadow-[-10px_0_32px_rgb(43_33_24/0.22)]' : `${tall ? 'h-[calc(96vh/var(--ui-zoom,1))]' : 'max-h-[calc(90vh/var(--ui-zoom,1))]'} rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] shadow-[0_3px_0_rgb(var(--band-0)),0_16px_40px_rgb(43_33_24/0.25)] animate-[scaleIn_0.15s_ease-out]`}`}>
        <header className={`${band} ${tall ? 'py-2' : 'py-4'}`}>
          <div className="min-w-0"><h2 className="truncate text-[15px] font-semibold">{title}</h2>{sub && <div className="num truncate text-[12.5px] text-white/75">{sub}</div>}</div>
          <div className="flex shrink-0 items-center gap-4">{actions}{right}
            <button onClick={onClose} aria-label="Fermer" className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>
        <div className={body}>{children}</div>
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  right,
  children,
  className = '',
  bodyClass = '',
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`card flex flex-col ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="text-xs text-ink-faint mt-0.5">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      <div className={`${bodyClass || 'p-4'}`}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'pos' | 'neg' | 'brand';
}) {
  const toneCls =
    tone === 'pos'
      ? 'text-gain'
      : tone === 'neg'
        ? 'text-accent-red'
        : tone === 'brand'
          ? 'text-accent-blue'
          : 'text-ink';
  return (
    <div className="flex flex-col gap-1">
      <span className="label-cap">{label}</span>
      <span className={`num text-xl font-semibold ${toneCls}`}>{value}</span>
      {sub && <span className="num text-xs text-ink-faint">{sub}</span>}
    </div>
  );
}

export function Pill({ tone, children }: { tone: 'pos' | 'neg' | 'neutral'; children: ReactNode }) {
  const cls =
    tone === 'pos'
      ? 'bg-gain/10 text-gain border border-gain/30'
      : tone === 'neg'
        ? 'bg-accent-red/10 text-accent-red border border-accent-red/30'
        : 'bg-bg-hover text-ink-muted border border-line';
  return <span className={`chip ${cls}`}>{children}</span>;
}

/**
 * "⋯" menu with the less frequent actions of a row (always visible, works on touch screens).
 * Drawn above the page (portal, fixed position) so a scrolling table never cuts it, and opened
 * upwards when there isn't room below the button.
 */
export function RowMenu({ items, label }: { items: { label: string; onClick: () => void; danger?: boolean }[]; label: string }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = pos !== null;
  // Below the button, or above it when there isn't room below.
  const place = () => {
    const box = btn.current?.getBoundingClientRect();
    if (!box || box.bottom < 0 || box.top > window.innerHeight) return null; // button scrolled out of sight
    // Screen pixels → CSS pixels of the zoomed page (see uiZoom.ts).
    const z = currentUiZoom();
    const r = { top: box.top / z, bottom: box.bottom / z, right: box.right / z };
    const vw = window.innerWidth / z, vh = window.innerHeight / z;
    const height = items.length * 40 + 12;
    const right = Math.max(8, vw - r.right);
    return vh - r.bottom < height + 8 && r.top > height + 8 ? { bottom: vh - r.top + 4, right } : { top: r.bottom + 4, right };
  };
  const toggle = () => setPos(open ? null : place());
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { const t = e.target as Node; if (!menu.current?.contains(t) && !btn.current?.contains(t)) setPos(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
    // The menu is pinned to the screen: when the page or a table scrolls, it follows its button.
    const close = () => setPos(place());
    document.addEventListener('mousedown', on);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', on); document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <div className="relative">
      <button ref={btn} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle} className={`rounded-md px-2 py-1 font-medium text-ink-muted hover:bg-bg-hover hover:text-ink ${open ? 'bg-bg-hover text-ink' : ''}`}>⋯</button>
      {open && createPortal(
        <div ref={menu} role="menu" style={{ position: 'fixed', top: pos.top, bottom: pos.bottom, right: pos.right }}
          className="z-50 min-w-[220px] overflow-hidden rounded-lg border border-line bg-bg-card py-1 text-sm shadow-xl">
          {items.map((it) => (
            <button key={it.label} role="menuitem" onClick={() => { setPos(null); it.onClick(); }} className={`block w-full px-3 py-2 text-left hover:bg-bg-hover ${it.danger ? 'text-accent-red' : 'text-ink'}`}>{it.label}</button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** "33,3" or "33.3" → "33.3" (what Number() reads); spaces (thousands) are dropped. */
export const toDot = (raw: string) => raw.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');

/**
 * Number field that takes a comma as well as a point. The browser's type="number" drops the comma
 * in some setups ("33,3" became "333"): this is a text field showing a comma, and it hands its
 * owner the value with a point, as `e.target.value`, so owners read it as before with Number().
 */
export function DecimalInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string | number; onChange: (e: { target: { value: string } }) => void;
}) {
  const shown = (v: string | number) => String(v ?? '').replace('.', ',');
  const [text, setText] = useState(shown(value));
  // Follow a value changed from outside (prefilled price, reset form), not the one being typed.
  useEffect(() => { if (toDot(text) !== String(value ?? '') && Number(toDot(text)) !== Number(value)) setText(shown(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input {...rest} type="text" inputMode="decimal" autoComplete="off" value={text}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,\s\u00a0\u202f-]/g, '');
        setText(raw);
        onChange({ target: { value: toDot(raw) } });
      }} />
  );
}
