import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import CustomPanel from '@/components/CustomPanel';
import { arrange, type CardWidth, type Layout } from '@/components/DashboardLayout';
import { appear, calm, glide, spots, vanish, type Spot } from '@/motion';

/** `width`: its width at the start, for a page whose cards can take the whole line or half of it (absent: always the whole line). */
export interface CustomBlock { id: string; label: string; node: ReactNode; width?: CardWidth; /** A long half card: the two half cards after it stack beside it. */ tall?: boolean; /** A folded card: half of the line even alone, the whole line once opened. */ small?: boolean }

/** A half card with no half card beside it takes the whole line (not a `small` one). `tall`: a half card over two lines. */
export function linesOf(cards: { id: string; width: CardWidth; tall?: boolean; small?: boolean }[]): Map<string, CardWidth | 'tall'> {
  const out = new Map<string, CardWidth | 'tall'>();
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].tall && [0, 1, 2].every((k) => cards[i + k]?.width === 'half')) {
      out.set(cards[i].id, 'tall').set(cards[++i].id, 'half').set(cards[++i].id, 'half');
      continue;
    }
    const pair = cards[i].width === 'half' && cards[i + 1]?.width === 'half';
    out.set(cards[i].id, pair || (cards[i].small && cards[i].width === 'half') ? 'half' : 'full');
    if (pair) out.set(cards[++i].id, 'half');
  }
  return out;
}

/** The cards of a page in the order chosen by the user, the hidden ones left out; `editing` opens « Personnaliser » beside them. */
export default function CustomCards({ blocks, layout, setLayout, editing, onDone, defaults }: {
  blocks: CustomBlock[]; layout: Layout; setLayout: (l: Layout) => void; editing: boolean; onDone: () => void;
  /** Cards hidden at the start (« Ordre d’origine » goes back to it). */
  defaults: string[];
}) {
  const ids = arrange(blocks.map((b) => b.id), layout.order.filter((id) => blocks.some((b) => b.id === id)));
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const [leaving, setLeaving] = useState<string[]>([]);
  const shown = ids.filter((id) => !layout.hidden.includes(id) || leaving.includes(id));
  const nodes = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, Spot> | null>(null), goTo = useRef<string | null>(null), opened = useRef<Layout | null>(null);
  const stops = useRef(new Map<string, () => void>());

  // The wrapper has no box of its own (the page's grid sees the card): the card inside is what moves.
  const elementsOf = (id: string) => [...(nodes.current.get(id)?.children ?? [])];
  const measure = () => { before.current = spots(new Map([...nodes.current.keys()].map((id) => [id, elementsOf(id)]))); };
  const show = (id: string) => { elementsOf(id)[0]?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); };

  /** Changes the page: the cards that stay slide to their place, a new one appears, a hidden one fades out first. */
  const change = (next: Layout) => {
    const out = shown.filter((id) => next.hidden.includes(id) && !leaving.includes(id));
    for (const id of leaving) if (!next.hidden.includes(id)) { stops.current.get(id)?.(); stops.current.delete(id); }
    measure();
    setLeaving([...leaving.filter((id) => next.hidden.includes(id)), ...out]);
    setLayout(next);
    for (const id of out) stops.current.set(id, vanish(elementsOf(id), () => { stops.current.delete(id); measure(); setLeaving((l) => l.filter((x) => x !== id)); }));
  };
  const widthOf = (id: string): CardWidth => layout.width?.[id] ?? byId.get(id)!.width ?? 'full';
  const sized = blocks.some((b) => b.width), lines = linesOf(shown.map((id) => ({ id, width: widthOf(id), tall: byId.get(id)!.tall, small: byId.get(id)!.small })));
  const key = shown.map((id) => `${id}:${lines.get(id)}`).join();
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old) return;
    const now = spots(new Map([...nodes.current.keys()].map((id) => [id, elementsOf(id)])));
    for (const [id, to] of now) { const from = old.get(id); if (from) glide(elementsOf(id), from, to); else appear(elementsOf(id)); }
    if (goTo.current) { show(goTo.current); goTo.current = null; }
  }, [key]);
  useEffect(() => { if (editing) opened.current = layout; }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const all = stops.current; return () => { for (const stop of all.values()) stop(); }; }, []);

  const same = (a: Layout, b: Layout) => a.order.join() === b.order.join() && [...a.hidden].sort().join() === [...b.hidden].sort().join()
    && ids.every((id) => (a.width?.[id] ?? byId.get(id)!.width) === (b.width?.[id] ?? byId.get(id)!.width));
  const origin: Layout = { order: [], hidden: defaults };
  // The cards of the other views of the page keep their order.
  const reorder = (next: string[], moved: string) => { goTo.current = moved; change({ ...layout, order: [...layout.order.filter((id) => !ids.includes(id)), ...next] }); };
  const toggle = (id: string) => {
    const on = layout.hidden.includes(id);
    if (on) goTo.current = id;
    change({ ...layout, hidden: on ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id] });
  };

  return (
    <>
      {shown.map((id) => (
        <div key={id} data-custom={id} data-width={sized ? lines.get(id) : undefined} className="contents" ref={(el) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); }}>
          <ErrorBoundary>{byId.get(id)!.node}</ErrorBoundary>
        </div>
      ))}
      {editing && (
        <CustomPanel cards={ids.map((id) => ({ id, label: byId.get(id)!.label, on: !layout.hidden.includes(id), width: sized ? widthOf(id) : undefined }))}
          onWidth={(id, w) => { goTo.current = id; change({ ...layout, width: { ...layout.width, [id]: w } }); }}
          onOrder={reorder} onToggle={toggle} onFind={show} onDone={onDone}
          onReset={same(layout, origin) ? undefined : () => change(origin)}
          onUndo={opened.current && !same(layout, opened.current) ? () => change(opened.current!) : undefined} />
      )}
    </>
  );
}
