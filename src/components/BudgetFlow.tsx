import { useEffect, useMemo, useRef, useState } from 'react';
import { eur0 } from '@/format';

/**
 * Where the month's money goes, as a flow diagram (Sankey):
 * incomes → budget → fixed / day-to-day / savings / left over → (detailed view) each category.
 * Pure SVG, no library. When spending and savings exceed incomes, an "Il manque" node
 * on the left makes the shortfall visible and keeps the flows balanced.
 */

export interface FlowItem { label: string; value: number }
export interface FlowGroup { id: 'fixes' | 'courantes' | 'epargne' | 'reste'; label: string; items: FlowItem[] }

const ON_CARD: Record<string, string> = {
  income: 'rgb(var(--second))',
  budget: 'rgb(var(--brand))',
  manque: 'rgb(var(--accent-red))',
  fixes: 'rgb(var(--accent-violet))',
  courantes: 'rgb(var(--accent-amber))',
  epargne: 'rgb(var(--gain))',
  reste: 'rgb(var(--cash))',
};

interface Node { key: string; label: string; value: number; col: number; color: string; y: number; h: number; outY: number; inY: number }
interface Link { from: Node; to: Node; value: number; color: string; sy: number; ty: number; w: number }

/** On the brown band: the light shades of its split bar. */
export const ON_BAND: Record<string, string> = { income: '#e8d5c0', budget: '#fff6ec', manque: '#ffb4a3', fixes: '#e3b5d3', courantes: '#f0c674', epargne: '#c9f0d6', reste: '#e8d5c0' };
/** Few lines stay thin instead of filling the whole height. */
const MAX_LINE = 64;
const NODE_W = 10;
const GAP = 10;
const MAX_INCOMES = 6;

/** Keeps the biggest lines, the rest in one "Autres …" line. */
function top(items: FlowItem[], max: number, other: string): FlowItem[] {
  const pos = items.filter((i) => i.value > 0.005).sort((a, b) => b.value - a.value);
  if (pos.length <= max) return pos;
  const kept = pos.slice(0, max - 1);
  return [...kept, { label: other, value: pos.slice(max - 1).reduce((s, i) => s + i.value, 0) }];
}

export default function BudgetFlow({ incomes, groups, detailed, height: H = 360, band }: { incomes: FlowItem[]; groups: FlowGroup[]; detailed: boolean; height?: number; /** Drawn on the brown band. */ band?: boolean }) {
  const COLORS = band ? ON_BAND : ON_CARD;
  const ink = band ? '#fff' : 'rgb(var(--ink))', soft = band ? '#e9dccd' : 'rgb(var(--ink-muted))', halo = band ? 'rgb(var(--band-2))' : 'rgb(var(--bg-card))';
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(760);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => { const cw = e[0]?.contentRect.width; if (cw) setW(cw); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Phones: global view only, narrower margins, name and amount on two lines.
  const narrow = w < 600;
  const W = narrow ? Math.max(300, w) : Math.max(560, w);
  const showDetail = detailed && !narrow;

  const layout = useMemo(() => {
    const inc = top(incomes, MAX_INCOMES, 'Autres revenus');
    const totalIn = inc.reduce((s, i) => s + i.value, 0);
    const gs = groups.map((g) => ({ ...g, items: top(g.items, 6, `Autres ${g.label.toLowerCase()}`), value: g.items.reduce((s, i) => s + Math.max(0, i.value), 0) })).filter((g) => g.value > 0.005);
    const totalOut = gs.reduce((s, g) => s + g.value, 0);
    const total = Math.max(totalIn, totalOut);
    if (total <= 0) return null;
    // One income and nothing missing: it feeds the groups directly (a "Budget" column would repeat it).
    const single = inc.length === 1 && totalOut <= totalIn + 0.005;
    const hubCol = single ? 0 : 1;
    const cols = (showDetail ? 4 : 3) - (single ? 1 : 0);
    const colNodes: Node[][] = Array.from({ length: cols }, () => []);
    const mk = (key: string, label: string, value: number, col: number, color: string): Node => {
      const n = { key, label, value, col, color, y: 0, h: 0, outY: 0, inY: 0 };
      colNodes[col].push(n);
      return n;
    };
    const left = inc.map((i, k) => mk(`in${k}`, i.label, i.value, 0, COLORS.income));
    if (totalOut > totalIn + 0.005) left.push(mk('manque', 'Il manque', totalOut - totalIn, 0, COLORS.manque));
    const budget = single ? left[0] : mk('budget', 'Budget', total, 1, COLORS.budget);
    const mids = gs.map((g) => mk(g.id, band ? g.label.replace(/^Dépenses (.)/, (_, c: string) => c.toUpperCase()) : g.label, g.value, hubCol + 1, COLORS[g.id]));
    const leaves = showDetail ? gs.flatMap((g) => (g.id === 'reste' ? [] : g.items.map((it, k) => ({ g, n: mk(`${g.id}-${k}`, it.label, it.value, hubCol + 2, COLORS[g.id]) })))) : [];

    // Vertical layout: one scale for all columns, the tallest column fills the height.
    const maxCount = Math.max(...colNodes.map((c) => c.length));
    const scale = Math.min(H - GAP * (maxCount - 1), MAX_LINE * maxCount) / total;
    for (const c of colNodes) {
      const used = c.reduce((s, n) => s + Math.max(2, n.value * scale), 0) + GAP * (c.length - 1);
      let y = (H - used) / 2;
      for (const n of c) { n.h = Math.max(2, n.value * scale); n.y = y; n.outY = y; n.inY = y; y += n.h + GAP; }
    }
    const links: Link[] = [];
    const link = (from: Node, to: Node, value: number, color: string) => {
      const wv = Math.max(1, value * scale);
      links.push({ from, to, value, color, sy: from.outY, ty: to.inY, w: wv });
      from.outY += wv; to.inY += wv;
    };
    if (!single) for (const n of left) link(n, budget, n.value, n.color);
    for (const m of mids) link(budget, m, m.value, m.color);
    for (const { g, n } of leaves) link(mids.find((m) => m.key === g.id)!, n, n.value, n.color);

    // Room for the longest « name amount » of the first and last columns (about 7 px a character), within a third of the width.
    const room = (list: Node[]) => Math.min(W / 3, Math.max(...list.map((n) => `${n.label} ${eur0(n.value)}`.length)) * 7 + 12);
    const padL = narrow ? 84 : Math.max(band ? 0 : 150, room(colNodes[0])), padR = narrow ? 96 : Math.max(band ? 0 : showDetail ? 170 : 190, room(colNodes[cols - 1]));
    const xs = Array.from({ length: cols }, (_, k) => padL + ((W - padL - padR - NODE_W) * k) / (cols - 1));
    return { nodes: colNodes.flat(), links, xs, cols };
  }, [incomes, groups, showDetail, W, narrow, H, COLORS, band]);

  if (!layout) return <div ref={ref} className="py-6 text-sm text-ink-faint">Ajoute tes revenus et tes dépenses pour voir le flux.</div>;
  const { nodes, links, xs, cols } = layout;
  // Columns too close: the middle ones keep their name only (the amount is in the hover bubble).
  const tight = xs[1] - xs[0] < 120;
  const path = (l: Link) => {
    const x0 = xs[l.from.col] + NODE_W, x1 = xs[l.to.col], c = (x0 + x1) / 2;
    return `M${x0},${l.sy} C${c},${l.sy} ${c},${l.ty} ${x1},${l.ty} L${x1},${l.ty + l.w} C${c},${l.ty + l.w} ${c},${l.sy + l.w} ${x0},${l.sy + l.w} Z`;
  };

  return (
    <div ref={ref} className="w-full overflow-x-auto">
      <svg viewBox={`0 -6 ${W} ${H + 12}`} width="100%" style={narrow ? undefined : { minWidth: 560 }} role="img" aria-label="Flux du budget : revenus, puis dépenses fixes, dépenses courantes, épargne et reste">
        {links.map((l, i) => (
          <path key={i} d={path(l)} fill={l.color} fillOpacity={band ? 0.3 : 0.22}>
            <title>{`${l.from.label} → ${l.to.label} : ${eur0(l.value)}`}</title>
          </path>
        ))}
        {nodes.map((n) => {
          const x = xs[n.col];
          const leftSide = n.col === 0;
          const tx = leftSide ? x - 8 : x + NODE_W + 8;
          const last = n.col === cols - 1;
          return (
            <g key={n.key}>
              <rect x={x} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.color}><title>{`${n.label} : ${eur0(n.value)}`}</title></rect>
              {narrow ? (
                <text x={tx} y={n.y + n.h / 2} textAnchor={leftSide ? 'end' : 'start'} fontSize={11}
                  className="num" fill={ink} stroke={halo} strokeWidth={last || leftSide ? 0 : 4} paintOrder="stroke">
                  <tspan x={tx} dy="-0.2em" fontWeight={600}>{n.label.length > 14 ? `${n.label.slice(0, 13)}…` : n.label}</tspan>
                  <tspan x={tx} dy="1.2em" fill={soft}>{eur0(n.value)}</tspan>
                </text>
              ) : (
                <text x={tx} y={n.y + n.h / 2} dy="0.35em" textAnchor={leftSide ? 'end' : 'start'} fontSize={12}
                  className="num" fill={ink} stroke={halo} strokeWidth={last || leftSide ? 0 : 4} paintOrder="stroke">
                  <tspan fontWeight={600}>{n.label}</tspan>
                  {(last || leftSide || !tight) && <tspan fill={soft}> {eur0(n.value)}</tspan>}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
