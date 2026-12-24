import { store } from '@/store';
import { useEffect, useState, type ReactNode } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';

/**
 * The overview's cards in the order chosen by the user, some of them hidden. Stored in this browser
 * (key `noobtrack-…`, so it is part of the backup). Nothing is ever deleted: a hidden card comes back in one click.
 */
export const LAYOUT_KEY = 'noobtrack-dashboard-layout';
export interface Layout { order: string[]; hidden: string[] }
export interface Block { id: string; label: string; node: ReactNode }

/**
 * 1.6.0: the market cards moved to their own page (« Le marché aujourd’hui » stands for them) and
 * « Évolution du patrimoine » goes up under the figures: an order saved before is updated once.
 */
const MOVED_160 = ['recap', 'rotation', 'lectures', 'evolution'];
export function migrate160(l: Layout): Layout {
  return { order: l.order.filter((id) => !MOVED_160.includes(id)), hidden: l.hidden.filter((id) => !['recap', 'rotation', 'lectures'].includes(id)) };
}

/**
 * 1.9.0: the overview keeps only the essentials (band, tiles, today, to do). The other cards stay one click away
 * in « Personnaliser », hidden at first: for everyone once, then as the user chooses.
 */
export const EXTRA_190 = ['evolution', 'repartition', 'allocation', 'projection', 'expo', 'top'];
export const DEFAULT_LAYOUT: Layout = { order: [], hidden: EXTRA_190 };
export function migrate190(l: Layout): Layout {
  return { order: l.order.filter((id) => id !== 'marche' && id !== 'todo'), hidden: [...new Set([...l.hidden.filter((id) => id !== 'marche' && id !== 'todo'), ...EXTRA_190])] };
}

function readLayout(): Layout {
  try {
    const v = JSON.parse(store.getItem(LAYOUT_KEY) ?? 'null');
    if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) {
      const l = { order: v.order.map(String), hidden: v.hidden.map(String) };
      return v.v === 190 ? l : migrate190(v.v === 160 ? l : migrate160(l));
    }
  } catch { /* default */ }
  return DEFAULT_LAYOUT;
}

/** Blocks in the saved order; blocks the saved order doesn't know yet (new card) keep their default place. */
export function arrange(ids: string[], order: string[]): string[] {
  const known = order.filter((id) => ids.includes(id));
  const out = [...known];
  ids.forEach((id, i) => {
    if (out.includes(id)) return;
    // Put a new card right after the card that precedes it by default.
    const prev = ids.slice(0, i).reverse().find((p) => out.includes(p));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  });
  return out;
}

/** Moves `id` one place up (-1) or down (+1) among the given ids. */
export function move(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function useDashboardLayout() {
  const [layout, setLayout] = useState<Layout>(readLayout);
  useEffect(() => { try { store.setItem(LAYOUT_KEY, JSON.stringify({ ...layout, v: 190 })); } catch { /* storage full: layout only */ } }, [layout]);
  return [layout, setLayout] as const;
}

const tool = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-bg-hover disabled:opacity-30';

/** The cards, in order; in edit mode each one gets ▲ ▼ and Masquer, and the hidden ones can be shown again. */
export default function DashboardBlocks({ blocks, layout, setLayout, editing, onEdit, onDone }: {
  blocks: Block[]; layout: Layout; setLayout: (l: Layout) => void; editing: boolean; onEdit: () => void; onDone: () => void;
}) {
  const ids = arrange(blocks.map((b) => b.id), layout.order);
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const shown = ids.filter((id) => !layout.hidden.includes(id));
  const hidden = ids.filter((id) => layout.hidden.includes(id));
  const save = (order: string[], hide: string[]) => setLayout({ order, hidden: hide });

  return (
    <>
      {shown.map((id, k) => {
        const b = byId.get(id)!;
        if (!editing) return <ErrorBoundary key={id}>{b.node}</ErrorBoundary>;
        return (
          <div key={id} className="relative rounded-xl outline-dashed outline-2 outline-offset-4 outline-line-strong">
            <div className="absolute -top-3.5 right-3 z-20 flex items-center gap-1 rounded-lg border border-line bg-bg-card px-2 py-0.5 text-xs font-semibold text-ink shadow-sm">
              <span className="mr-1 font-normal text-ink-muted">{b.label}</span>
              <button className={tool} disabled={k === 0} onClick={() => save(move(shown, id, -1).concat(hidden), layout.hidden)} title="Monter cette carte" aria-label={`Monter ${b.label}`}><ChevronUp size={14} /></button>
              <button className={tool} disabled={k === shown.length - 1} onClick={() => save(move(shown, id, 1).concat(hidden), layout.hidden)} title="Descendre cette carte" aria-label={`Descendre ${b.label}`}><ChevronDown size={14} /></button>
              <button className={tool} onClick={() => save(ids, [...layout.hidden, id])} title="Masquer cette carte (elle se remet en un clic)" aria-label={`Masquer ${b.label}`}><EyeOff size={14} /> Masquer</button>
            </div>
            <ErrorBoundary>{b.node}</ErrorBoundary>
          </div>
        );
      })}
      {editing && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-3 text-[13px] text-ink-muted">
          <span>{hidden.length ? 'Cartes masquées :' : 'Aucune carte masquée.'}</span>
          {hidden.map((id) => (
            <button key={id} onClick={() => save(ids, layout.hidden.filter((h) => h !== id))} className="inline-flex items-center gap-1 rounded-md border border-line bg-bg-card px-2 py-1 font-medium text-ink hover:bg-bg-hover" title="Afficher de nouveau cette carte">
              <Eye size={13} /> {byId.get(id)!.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-3">
            {(layout.order.length > 0 || layout.hidden.join() !== DEFAULT_LAYOUT.hidden.join()) && <button onClick={() => setLayout(DEFAULT_LAYOUT)} className="font-semibold text-brand hover:underline" title="Les cartes d’origine, dans leur ordre">Ordre d’origine</button>}
            <button onClick={onDone} className="btn-primary text-xs">Terminer</button>
          </span>
        </div>
      )}
      {!editing && hidden.some((id) => !EXTRA_190.includes(id)) && (
        <p className="text-center text-[12.5px] text-ink-muted">
          {hidden.length} carte{hidden.length > 1 ? 's' : ''} masquée{hidden.length > 1 ? 's' : ''} ({hidden.map((id) => byId.get(id)!.label).join(', ')}) ·{' '}
          <button onClick={onEdit} className="font-semibold text-brand hover:underline">Personnaliser</button>
        </p>
      )}
    </>
  );
}
