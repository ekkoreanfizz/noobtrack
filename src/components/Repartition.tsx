import Unfold from '@/components/Unfold';
import { Fragment, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { eur0, fr } from '@/format';
import LinesBlock, { linesRowProps } from '@/components/LinesBlock';

export interface RepItem {
  label: string;
  value: number;
  /** Grey: not invested, "Autres", "Non renseigné". */
  muted?: boolean;
  /** What a grouped line ("Autres (n)") holds: shown when the line is opened. */
  children?: RepItem[];
  /** The lines behind this item (shown on double-click). */
  lines?: { name: string; value: number }[];
  /** The sub-sectors of a sector, each with the lines behind it. */
  subs?: { name: string; value: number; lines: { name: string; value: number }[] }[];
  /** Shown above the lines (e.g. "the ETF doesn't detail these countries"). */
  note?: string;
  /** Shorter text shown in the list (the full label stays in the hover bubble and the lines). */
  short?: string;
}

/** Hover text of a line that opens. */
export const openHint = (open: boolean, n: number) => (open ? 'Cliquer pour refermer' : `Cliquer pour voir le détail des ${n} éléments regroupés`);

/**
 * The one way to show a breakdown in the app: label, bar, amount, share.
 * The bar length is the share of the total, so 30 % looks the same everywhere.
 */
export default function Repartition({ items, total, hover, onHover, hint, color }: { items: RepItem[]; total?: number; hover?: string | null; onHover?: (label: string | null) => void; hint?: string; /** Colour of the bars (the countries' list takes the map's blue). */ color?: string }) {
  // The grouped lines ("Autres (n)") that are open.
  const [open, setOpen] = useState<string[]>([]);
  // The row whose lines are shown.
  const [pin, setPin] = useState<string | null>(null);
  const sum = total ?? items.reduce((s, i) => s + i.value, 0);
  if (sum <= 0) return <p className="text-sm text-ink-faint py-2">Rien à répartir pour l’instant.</p>;
  const row = (it: RepItem, sub: boolean) => {
    const pct = (it.value / sum) * 100;
    const kids = it.children?.length ? it.children : null;
    const isOpen = !!kids && open.includes(it.label);
    const toggle = () => setOpen((o) => (o.includes(it.label) ? o.filter((x) => x !== it.label) : [...o, it.label]));
    const linesOpen = !kids && pin === it.label && !!it.lines?.length;
    return (
      <Fragment key={it.label}>
      <div onMouseEnter={onHover && (() => onHover(it.label))} onMouseLeave={onHover && (() => onHover(null))}
        {...(kids ? { role: 'button', tabIndex: 0, 'aria-expanded': isOpen, title: openHint(isOpen, kids.length), onClick: toggle,
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } } }
          : it.lines?.length ? linesRowProps(it.label, pin === it.label, () => setPin(pin === it.label ? null : it.label)) : {})}
        className={`num -mx-2 grid grid-cols-[minmax(0,1.25fr)_minmax(48px,1fr)_76px_52px] items-center gap-3 rounded-md px-2 text-sm transition ${sub ? 'py-1' : 'py-1.5'} ${kids || it.lines?.length ? 'cursor-pointer select-none hover:bg-bg-hover' : ''} ${hover === it.label || pin === it.label ? 'bg-bg-hover' : ''} ${hover && hover !== it.label ? 'opacity-60' : ''}`}>
        <span className={`flex min-w-0 items-center gap-1 ${sub ? 'pl-4 text-[13px] text-ink-muted' : it.muted ? 'text-ink-muted' : 'text-ink'}`}>
          <span className="truncate" title={it.short ? it.label : undefined}>{it.short ?? it.label}</span>
          {kids && <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />}
        </span>
        {/* Detail rows: no bar (a few pixels wide, it would only add noise). */}
        {sub ? <span /> : (
          <div className="h-2 rounded bg-line-soft overflow-hidden">
            <div className={`h-2 rounded ${it.muted ? 'bg-cash' : color ? '' : 'bg-bar'}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%`, ...(color && !it.muted ? { background: color } : {}) }} />
          </div>
        )}
        <span className={`text-right whitespace-nowrap ${sub ? 'text-[13px] text-ink-muted' : 'text-ink'}`}>{eur0(it.value)}</span>
        <span className={`text-right text-ink-muted whitespace-nowrap ${sub ? 'text-[13px]' : ''}`}>{fr(pct, 1)}&nbsp;%</span>
      </div>
      {!!it.lines?.length && !kids && <Unfold open={linesOpen}><LinesBlock label={it.label} lines={it.lines} note={it.note} onClose={() => setPin(null)} /></Unfold>}
      </Fragment>
    );
  };
  return (
    <div>
      {items.map((it) => (
        <Fragment key={it.label}>
          {row(it, false)}
          {it.children?.length ? <Unfold open={open.includes(it.label)}><div className="mb-1 ml-1 max-h-[244px] overflow-y-auto overflow-x-hidden border-l border-line pr-1">{it.children.map((c) => row(c, true))}</div></Unfold> : null}
        </Fragment>
      ))}
      {hint && items.some((i) => i.lines?.length || i.children?.some((c) => c.lines?.length)) && <p className="mt-1 text-[11px] text-ink-faint">{hint}</p>}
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
  if (rest.length) out.push({ label: `Autres (${rest.length})`, value: rest.reduce((s, i) => s + i.value, 0), muted: true, children: rest });
  return [...out, ...muted];
}
