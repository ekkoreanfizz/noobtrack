import { store } from '@/store';
import { useEffect, useState } from 'react';
import CustomCards, { type CustomBlock } from '@/components/CustomCards';
import HiddenCards from '@/components/HiddenCards';

/**
 * The overview's cards in the order chosen by the user, some of them hidden. Stored in this browser
 * (key `noobtrack-…`, so it is part of the backup). Nothing is ever deleted: a hidden card comes back in one click.
 */
export const LAYOUT_KEY = 'noobtrack-dashboard-layout';
export type CardWidth = 'half' | 'full';
/** `width`: only the cards whose width was changed by the user. */
export interface Layout { order: string[]; hidden: string[]; width?: Record<string, CardWidth> }
/** The widths read from the storage: anything else than half or full is left out. */
export const widthsOf = (v: unknown): Record<string, CardWidth> => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, w]) => w === 'half' || w === 'full'));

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
      const l: Layout = { order: v.order.map(String), hidden: v.hidden.map(String), width: widthsOf(v.width) };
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

export function useDashboardLayout() {
  const [layout, setLayout] = useState<Layout>(readLayout);
  useEffect(() => { try { store.setItem(LAYOUT_KEY, JSON.stringify({ ...layout, v: 190 })); } catch { /* storage full: layout only */ } }, [layout]);
  return [layout, setLayout] as const;
}

/** The overview's cards, and a reminder of the ones the user hid. */
export default function DashboardBlocks({ blocks, layout, setLayout, editing, onEdit, onDone }: {
  blocks: CustomBlock[]; layout: Layout; setLayout: (l: Layout) => void; editing: boolean; onEdit: () => void; onDone: () => void;
}) {
  return (
    <>
      <div className="custom-grid empty:hidden">
      <CustomCards blocks={blocks} layout={layout} setLayout={setLayout} editing={editing} onDone={onDone} defaults={DEFAULT_LAYOUT.hidden} />
      </div>
      {!editing && <HiddenCards names={blocks.filter((b) => layout.hidden.includes(b.id) && !EXTRA_190.includes(b.id)).map((b) => b.label)} onEdit={onEdit} />}
    </>
  );
}
