import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-xl border border-line bg-bg-panel shadow-xl animate-[scaleIn_0.15s_ease-out]`}>
        <header className="flex items-center justify-between border-b border-line-soft px-5 py-3.5 sticky top-0 bg-bg-panel z-10">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-md p-1 text-ink-faint hover:text-ink hover:bg-bg-hover transition">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="p-5">{children}</div>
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
        <header className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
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

/** "⋯" menu with the less frequent actions of a row (always visible, works on touch screens). */
export function RowMenu({ items, label }: { items: { label: string; onClick: () => void; danger?: boolean }[]; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', on);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', on); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded-md px-2 py-1 font-bold text-ink-muted hover:bg-bg-hover hover:text-ink">⋯</button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 min-w-[220px] overflow-hidden rounded-lg border border-line bg-bg-card py-1 text-sm shadow-xl">
          {items.map((it) => (
            <button key={it.label} role="menuitem" onClick={() => { setOpen(false); it.onClick(); }} className={`block w-full px-3 py-2 text-left hover:bg-bg-hover ${it.danger ? 'text-accent-red' : 'text-ink'}`}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
