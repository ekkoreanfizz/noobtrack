import { useEffect, type ReactNode } from 'react';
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
      <div className={`relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-xl border border-line bg-bg-panel shadow-xl animate-[scaleIn_0.15s_ease-out]`}>
        <header className="flex items-center justify-between border-b border-line-soft px-5 py-3.5 sticky top-0 bg-bg-panel z-10">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-ink-faint hover:text-ink hover:bg-bg-hover transition">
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
      ? 'text-brand'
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
      ? 'bg-brand-glow text-brand border border-brand/30'
      : tone === 'neg'
        ? 'bg-accent-red/10 text-accent-red border border-accent-red/30'
        : 'bg-bg-hover text-ink-muted border border-line';
  return <span className={`chip ${cls}`}>{children}</span>;
}
