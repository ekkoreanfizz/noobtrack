import { eur0, fr } from '@/format';

export interface RepItem {
  label: string;
  value: number;
  /** Grey: not invested, "Autres", "Non renseigné". */
  muted?: boolean;
}

/**
 * The one way to show a breakdown in the app: label, bar, amount, share.
 * The bar length is the share of the total, so 30 % looks the same everywhere.
 */
export default function Repartition({ items, total, hover, onHover }: { items: RepItem[]; total?: number; hover?: string | null; onHover?: (label: string | null) => void }) {
  const sum = total ?? items.reduce((s, i) => s + i.value, 0);
  if (sum <= 0) return <p className="text-sm text-ink-faint py-2">Rien à répartir pour l’instant.</p>;
  return (
    <div>
      {items.map((it) => {
        const pct = (it.value / sum) * 100;
        return (
          <div key={it.label} onMouseEnter={onHover && (() => onHover(it.label))} onMouseLeave={onHover && (() => onHover(null))}
            className={`num -mx-2 grid grid-cols-[minmax(0,150px)_minmax(60px,1fr)_auto_52px] items-center gap-3 rounded-md px-2 py-1.5 text-sm transition ${hover === it.label ? 'bg-bg-hover' : ''} ${hover && hover !== it.label ? 'opacity-60' : ''}`}>
            <span className={`truncate ${it.muted ? 'text-ink-muted' : 'text-ink'}`} title={it.label}>{it.label}</span>
            <div className="h-2 rounded bg-line-soft overflow-hidden">
              <div className={`h-2 rounded ${it.muted ? 'bg-cash' : 'bg-bar'}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
            </div>
            <span className="text-right text-ink whitespace-nowrap">{eur0(it.value)}</span>
            <span className="text-right text-ink-muted whitespace-nowrap">{fr(pct, 1)}&nbsp;%</span>
          </div>
        );
      })}
    </div>
  );
}

/** Largest items, then "Autres (n)", then muted items (e.g. "Non renseigné") last. */
export function topItems(items: RepItem[], max = 6): RepItem[] {
  const main = items.filter((i) => !i.muted && i.value > 0.005).sort((a, b) => b.value - a.value);
  const muted = items.filter((i) => i.muted && i.value > 0.005);
  const head = main.slice(0, max);
  const rest = main.slice(max);
  const out = [...head];
  if (rest.length) out.push({ label: `Autres (${rest.length})`, value: rest.reduce((s, i) => s + i.value, 0), muted: true });
  return [...out, ...muted];
}
