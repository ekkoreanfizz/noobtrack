import { useMemo, useRef, useState, useEffect } from 'react';

export interface SankeyNode {
  name: string;
  color?: string;
  order?: number;
  align?: 'top' | 'bottom';
}

export interface SankeyLink {
  source: number;
  target: number;
  value: number;
  color?: string;
}

interface SankeyDiagramProps {
  nodes: SankeyNode[];
  links: SankeyLink[];
  bg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
}

interface LayoutNode {
  index: number;
  name: string;
  color: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
  col: number;
}

interface LayoutLink {
  source: LayoutNode;
  target: LayoutNode;
  value: number;
  color: string;
  path: string;
  sy: number;
  ty: number;
  thickness: number;
}

const NODE_WIDTH = 15;
const NODE_PADDING = 40;
const MARGIN = { top: 20, right: 130, bottom: 20, left: 130 };

const H = 460;
const INNER_H = H - MARGIN.top - MARGIN.bottom;
const MIN_W = 640;

export default function SankeyDiagram({
  nodes,
  links,
  bg,
  textColor,
  mutedColor,
}: SankeyDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerW, setContainerW] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerW(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = Math.max(MIN_W, containerW || MIN_W);
  const INNER_W = W - MARGIN.left - MARGIN.right;

  const layout = useMemo(
    () => computeLayout(nodes, links, W, INNER_W, INNER_H),
    [nodes, links, W, INNER_W, INNER_H],
  );

  if (layout.nodes.length === 0) {
    return (
      <div ref={containerRef} className="h-full grid place-items-center text-sm" style={{ color: mutedColor }}>
        Aucune donnée à afficher.
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-full w-full" style={{ background: bg }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
      >
        <defs>
          {layout.links.map((l, i) => {
            const id = `grad-${i}`;
            const x1 = l.source.x + NODE_WIDTH;
            const x2 = l.target.x;
            return (
              <linearGradient
                key={id}
                id={id}
                gradientUnits="userSpaceOnUse"
                x1={x1}
                y1={l.sy + l.thickness / 2}
                x2={x2}
                y2={l.ty + l.thickness / 2}
              >
                <stop offset="0%" stopColor={l.color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={l.color} stopOpacity={0.35} />
              </linearGradient>
            );
          })}
        </defs>

        {/* Links — filled ribbons, no stroke */}
        {layout.links.map((l, i) => (
          <path
            key={`link-${i}`}
            d={l.path}
            fill={`url(#grad-${i})`}
            fillOpacity={0.45}
            stroke="none"
            className="sankey-link"
          />
        ))}

        {/* Nodes */}
        {layout.nodes.map((n) => {
          const isLeft = n.x < W / 2;
          const labelX = isLeft ? n.x - 15 : n.x + NODE_WIDTH + 15;
          const anchor = isLeft ? 'end' : 'start';

          return (
            <g key={`node-${n.index}`}>
              <rect
                x={n.x}
                y={n.y}
                width={NODE_WIDTH}
                height={Math.max(2, n.height)}
                rx={2}
                fill={n.color}
                fillOpacity={0.85}
                stroke="none"
              />
              <text
                x={labelX}
                y={n.y + Math.max(2, n.height) / 2 - 2}
                dy="0.35em"
                textAnchor={anchor}
                fill={textColor}
                fontSize={11}
                fontWeight={600}
              >
                {n.name}
              </text>
              <text
                x={labelX}
                y={n.y + Math.max(2, n.height) / 2 + 11}
                dy="0.35em"
                textAnchor={anchor}
                fill={mutedColor}
                fontSize={9}
              >
                {n.value > 0 ? `${n.value.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €` : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function computeLayout(
  nodes: SankeyNode[],
  links: SankeyLink[],
  W: number,
  INNER_W: number,
  INNER_H: number,
): { nodes: LayoutNode[]; links: LayoutLink[] } {
  if (nodes.length === 0) return { nodes: [], links: [] };

  const incoming = new Set(links.map((l) => l.target));
  const outgoing = new Set(links.map((l) => l.source));

  const colOf = (idx: number): number => {
    if (incoming.has(idx) && outgoing.has(idx)) return 1;
    if (outgoing.has(idx) && !incoming.has(idx)) return 0;
    return 2;
  };

  const cols = [0, 1, 2];
  const colX = (c: number) => MARGIN.left + (c / 2) * INNER_W;

  // Node values
  const inVal = new Array(nodes.length).fill(0);
  const outVal = new Array(nodes.length).fill(0);
  for (const l of links) {
    outVal[l.source] += l.value;
    inVal[l.target] += l.value;
  }
  const nodeVal = nodes.map((_, i) => Math.max(inVal[i], outVal[i]));

  // Count nodes per column to compute available height with padding
  const colCounts = cols.map((c) => nodes.filter((_, i) => colOf(i) === c).length);
  const totalPaddingPerCol = colCounts.map((cnt) => Math.max(0, cnt - 1) * NODE_PADDING);
  const availHeightPerCol = totalPaddingPerCol.map((tp) => INNER_H - tp);

  // Sum of values per column
  const colSums = cols.map((c) =>
    nodes.reduce((s, _, i) => (colOf(i) === c ? s + nodeVal[i] : s), 0),
  );

  // Scale per column so nodes + padding fit exactly
  const scalePerCol = cols.map((c) =>
    colSums[c] > 0 && availHeightPerCol[c] > 0 ? availHeightPerCol[c] / colSums[c] : 0,
  );

  // Use the minimum scale across columns so everything fits
  const scale = Math.min(...scalePerCol.filter((s) => s > 0), 0.5);

  // Sort nodes within each column by value desc, unless an explicit order is set
  const colIndices = cols.map((c) =>
    nodes
      .map((_, i) => i)
      .filter((i) => colOf(i) === c)
      .sort((a, b) => {
        const oa = nodes[a].order;
        const ob = nodes[b].order;
        if (oa !== undefined && ob !== undefined) return oa - ob;
        if (oa !== undefined) return -1;
        if (ob !== undefined) return 1;
        return nodeVal[b] - nodeVal[a];
      }),
  );

  const layoutNodes: LayoutNode[] = [];
  const posMap = new Map<number, LayoutNode>();

  for (const c of cols) {
    let y = MARGIN.top;
    const x = colX(c);
    for (const i of colIndices[c]) {
      const h = nodeVal[i] * scale;
      const nodeY = nodes[i].align === 'bottom'
        ? MARGIN.top + INNER_H - h
        : y;
      const ln: LayoutNode = {
        index: i,
        name: nodes[i].name,
        color: nodes[i].color ?? '#64748b',
        value: nodeVal[i],
        x,
        y: nodeY,
        width: NODE_WIDTH,
        height: h,
        col: c,
      };
      layoutNodes.push(ln);
      posMap.set(i, ln);
      y += h + NODE_PADDING;
    }
  }

  // Build links with vertical offsets within each node
  const srcOffsets = new Map<number, number>();
  const tgtOffsets = new Map<number, number>();

  const layoutLinks: LayoutLink[] = links.map((l) => {
    const sNode = posMap.get(l.source)!;
    const tNode = posMap.get(l.target)!;

    const sOff = srcOffsets.get(l.source) ?? 0;
    const tOff = tgtOffsets.get(l.target) ?? 0;
    const thickness = l.value * scale;

    const sy = sNode.y + sOff;
    const ty = tNode.y + tOff;

    const path = ribbonPath(
      sNode.x + NODE_WIDTH,
      sy,
      tNode.x,
      ty,
      thickness,
    );

    srcOffsets.set(l.source, sOff + thickness);
    tgtOffsets.set(l.target, tOff + thickness);

    return {
      source: sNode,
      target: tNode,
      value: l.value,
      color: l.color ?? '#64748b',
      path,
      sy,
      ty,
      thickness,
    };
  });

  return { nodes: layoutNodes, links: layoutLinks };
}

function ribbonPath(x1: number, y1: number, x2: number, y2: number, thickness: number): string {
  const t = Math.max(1, thickness);
  const dx = Math.max(1, x2 - x1);
  const cp = dx * 0.45;

  const y1b = y1 + t;
  const y2b = y2 + t;

  return [
    `M ${x1} ${y1}`,
    `C ${x1 + cp} ${y1}, ${x2 - cp} ${y2}, ${x2} ${y2}`,
    `L ${x2} ${y2b}`,
    `C ${x2 - cp} ${y2b}, ${x1 + cp} ${y1b}, ${x1} ${y1b}`,
    'Z',
  ].join(' ');
}
