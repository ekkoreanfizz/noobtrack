import { store } from '@/store';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import CustomCards, { type CustomBlock } from '@/components/CustomCards';
import HiddenCards from '@/components/HiddenCards';
import { widthsOf, type Layout } from '@/components/DashboardLayout';

/**
 * « Personnaliser » for a page (Investissements, Actualité du marché): its cards keep their usual place,
 * each one can be moved and hidden in a column beside the page (CustomPanel); a hidden card comes back in one click.
 * Stored in this browser under a `noobtrack-…` key, so it is part of the backup.
 */
interface Ctx { editing: boolean; layout: Layout; setLayout: (l: Layout) => void; toggle: () => void; /** Cards hidden at the start. */ defaults: string[] }
const CustomCtx = createContext<Ctx>({ editing: false, layout: { order: [], hidden: [] }, setLayout: () => {}, toggle: () => {}, defaults: [] });

function read(key: string): Layout {
  try {
    const v = JSON.parse(store.getItem(key) ?? 'null');
    if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) return { order: v.order.map(String), hidden: v.hidden.map(String), width: widthsOf(v.width) };
  } catch { /* default */ }
  return { order: [], hidden: [] };
}

/**
 * `extras`: cards hidden by default (still offered in « Personnaliser »). They are hidden once for an
 * existing layout too (flag `<key>-190`), then the person's choice is kept. `back`: cards that were extras and are not any more, shown again once.
 */
export function useCustomLayout(key: string, extras: string[] = [], back: string[] = []) {
  const [layout, setLayout] = useState<Layout>(() => {
    const l = read(key);
    if (back.length) try { if (!store.getItem(`${key}-1923`)) { store.setItem(`${key}-1923`, '1'); l.hidden = l.hidden.filter((id) => !back.includes(id)); store.setItem(key, JSON.stringify(l)); } } catch { /* storage unavailable */ }
    if (!extras.length) return l;
    try { if (store.getItem(`${key}-190`)) return l; store.setItem(`${key}-190`, '1'); } catch { /* storage unavailable */ }
    const first = { ...l, hidden: [...new Set([...l.hidden, ...extras])] };
    try { store.setItem(key, JSON.stringify(first)); } catch { /* storage unavailable */ }
    return first;
  });
  const [editing, setEditing] = useState(false);
  useEffect(() => { try { store.setItem(key, JSON.stringify(layout)); } catch { /* storage full: layout only */ } }, [key, layout]);
  return { layout, setLayout, editing, setEditing };
}

export function CustomProvider({ value, children }: { value: Ctx; children: ReactNode }) {
  return <CustomCtx.Provider value={value}>{children}</CustomCtx.Provider>;
}

/** The page's cards, in the saved order. */
export function CustomBlocks({ blocks }: { blocks: CustomBlock[] }) {
  const { editing, layout, setLayout, toggle, defaults } = useContext(CustomCtx);
  return <CustomCards blocks={blocks} layout={layout} setLayout={setLayout} editing={editing} onDone={toggle} defaults={defaults} />;
}

/** The « Personnaliser » / « Terminer » button of the page header. */
export function CustomButton({ className = '' }: { className?: string }) {
  const ctx = useContext(CustomCtx);
  return (
    <button onClick={ctx.toggle} aria-pressed={ctx.editing} className={ctx.editing ? `btn-primary text-xs ${className}` : `text-[13px] text-ink-muted hover:text-ink hover:underline ${className}`}
      title="Choisir l’ordre des cartes et masquer celles qui ne te servent pas">{ctx.editing ? 'Terminer' : 'Personnaliser'}</button>
  );
}

/** Under the page: a reminder of the cards hidden by the user (not of those hidden at the start). */
export function CustomBar({ labels }: { labels: Record<string, string> }) {
  const { editing, layout, toggle, defaults } = useContext(CustomCtx);
  return editing ? null : <HiddenCards names={layout.hidden.filter((id) => labels[id] && !defaults.includes(id)).map((id) => labels[id])} onEdit={toggle} />;
}

/** Everything a page needs: the stored layout, the edit mode, and the provider value. */
export function useCustomPage(key: string, extras: string[] = [], back: string[] = []): Ctx {
  const c = useCustomLayout(key, extras, back);
  return { editing: c.editing, layout: c.layout, setLayout: c.setLayout, toggle: () => c.setEditing((v) => !v), defaults: extras };
}
