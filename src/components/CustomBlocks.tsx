import { store } from '@/store';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import { arrange, move, type Layout } from '@/components/DashboardLayout';

/**
 * « Personnaliser » for a page (Investissements, Actualité du marché): its cards keep their usual place,
 * each one can be moved up or down within its group and hidden; a hidden card comes back in one click.
 * Stored in this browser under a `noobtrack-…` key, so it is part of the backup.
 */
export interface CustomBlock { id: string; label: string; node: ReactNode; wide?: boolean; /** Starts with a bare line (no card): room above it for the tools. */ bare?: boolean }
interface Ctx { editing: boolean; layout: Layout; setLayout: (l: Layout) => void; toggle: () => void }
const CustomCtx = createContext<Ctx>({ editing: false, layout: { order: [], hidden: [] }, setLayout: () => {}, toggle: () => {} });

function read(key: string): Layout {
  try {
    const v = JSON.parse(store.getItem(key) ?? 'null');
    if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) return { order: v.order.map(String), hidden: v.hidden.map(String) };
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
    return { ...l, hidden: [...new Set([...l.hidden, ...extras])] };
  });
  const [editing, setEditing] = useState(false);
  useEffect(() => { try { store.setItem(key, JSON.stringify(layout)); } catch { /* storage full: layout only */ } }, [key, layout]);
  return { layout, setLayout, editing, setEditing };
}

export function CustomProvider({ value, children }: { value: Ctx; children: ReactNode }) {
  return <CustomCtx.Provider value={value}>{children}</CustomCtx.Provider>;
}

const tool = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-bg-hover disabled:opacity-30';

/** One group of cards (moved among themselves), in the saved order, the hidden ones left out. */
export function CustomBlocks({ blocks }: { blocks: CustomBlock[] }) {
  const { editing, layout, setLayout } = useContext(CustomCtx);
  const ids = arrange(blocks.map((b) => b.id), layout.order.filter((id) => blocks.some((b) => b.id === id)));
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const shown = ids.filter((id) => !layout.hidden.includes(id));
  // The other groups' order is kept as it is: only this group's ids are put in their new order.
  const reorder = (next: string[]) => {
    const mine = new Set(ids);
    const others = layout.order.filter((id) => !mine.has(id));
    setLayout({ ...layout, order: [...others, ...next, ...ids.filter((id) => !next.includes(id))] });
  };
  return (
    <>
      {shown.map((id, k) => {
        const b = byId.get(id)!;
        if (!editing) return <ErrorBoundary key={id}>{b.node}</ErrorBoundary>;
        return (
          <div key={id} className={`relative rounded-xl outline-dashed outline-2 outline-offset-4 outline-line-strong ${b.wide ? 'col-span-full' : ''} ${b.bare ? 'pt-9' : ''}`} data-custom={id}>
            <div className="absolute -top-3.5 right-3 z-20 flex items-center gap-1 rounded-lg border border-line bg-bg-card px-2 py-0.5 text-xs font-semibold text-ink shadow-sm">
              <span className="mr-1 font-normal text-ink-muted">{b.label}</span>
              <button className={tool} disabled={k === 0} onClick={() => reorder(move(shown, id, -1))} title="Monter cette carte" aria-label={`Monter ${b.label}`}><ChevronUp size={14} /></button>
              <button className={tool} disabled={k === shown.length - 1} onClick={() => reorder(move(shown, id, 1))} title="Descendre cette carte" aria-label={`Descendre ${b.label}`}><ChevronDown size={14} /></button>
              <button className={tool} onClick={() => setLayout({ ...layout, hidden: [...layout.hidden, id] })} title="Masquer cette carte (elle se remet en un clic)" aria-label={`Masquer ${b.label}`}><EyeOff size={14} /> Masquer</button>
            </div>
            <ErrorBoundary>{b.node}</ErrorBoundary>
          </div>
        );
      })}
    </>
  );
}

/** The « Personnaliser » / « Terminer » button of the page header. */
export function CustomButton({ className = '' }: { className?: string }) {
  const ctx = useContext(CustomCtx);
  return (
    <button onClick={ctx.toggle} aria-pressed={ctx.editing} className={ctx.editing ? `btn-primary text-xs ${className}` : `text-[13px] text-ink-muted hover:text-ink hover:underline ${className}`}
      title="Choisir l’ordre des cartes et masquer celles qui ne te servent pas">{ctx.editing ? 'Terminer' : 'Personnaliser'}</button>
  );
}

/** Under the page: the hidden cards (one click to show again), « Ordre d’origine » and « Terminer ». */
export function CustomBar({ labels, defaults = [] }: { labels: Record<string, string>; /** Hidden by default: no reminder for them. */ defaults?: string[] }) {
  const ctx = useContext(CustomCtx);
  const { editing, layout, setLayout } = ctx;
  const hidden = layout.hidden.filter((id) => labels[id]);
  if (!editing) {
    const mine = hidden.filter((id) => !defaults.includes(id));
    if (!mine.length) return null;
    return (
      <p className="text-center text-[12.5px] text-ink-muted">
        {mine.length} carte{mine.length > 1 ? 's' : ''} masquée{mine.length > 1 ? 's' : ''} ({mine.map((id) => labels[id]).join(', ')}) ·{' '}
        <button onClick={ctx.toggle} className="font-semibold text-brand hover:underline">Personnaliser</button>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-3 text-[13px] text-ink-muted">
      <span>{hidden.length ? 'Cartes masquées :' : 'Aucune carte masquée.'}</span>
      {hidden.map((id) => (
        <button key={id} onClick={() => setLayout({ ...layout, hidden: layout.hidden.filter((h) => h !== id) })} className="inline-flex items-center gap-1 rounded-md border border-line bg-bg-card px-2 py-1 font-medium text-ink hover:bg-bg-hover" title="Afficher de nouveau cette carte">
          <Eye size={13} /> {labels[id]}
        </button>
      ))}
      <span className="ml-auto flex items-center gap-3">
        {(layout.order.length > 0 || layout.hidden.join() !== defaults.join()) && <button onClick={() => setLayout({ order: [], hidden: defaults })} className="font-semibold text-brand hover:underline" title="Toutes les cartes, dans l’ordre d’origine">Ordre d’origine</button>}
        <button onClick={ctx.toggle} className="btn-primary text-xs">Terminer</button>
      </span>
    </div>
  );
}

/** Everything a page needs: the stored layout, the edit mode, and the provider value. */
export function useCustomPage(key: string, extras: string[] = [], back: string[] = []): Ctx {
  const c = useCustomLayout(key, extras, back);
  return { editing: c.editing, layout: c.layout, setLayout: c.setLayout, toggle: () => c.setEditing((v) => !v) };
}
