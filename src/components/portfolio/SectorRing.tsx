import { useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { RepItem } from '@/components/Repartition';
import LinesBubble, { spotIn, type BubbleSpot } from '@/components/LinesBubble';
import { eur0, fr } from '@/format';

/** « Terre douce »: blues, terracotta, ochre and sage, matched to the page's brown and blue (chosen with Aubin, 1.9.0). */
export const SECTOR_PALETTE = ['#24566f', '#c0703f', '#5b93ad', '#d9a441', '#a66b8f', '#6f8f5a', '#8a5a3c', '#b9c7cf', '#9aa86f'];
const OTHER = '#d8cfc0';
const MAX_ROWS = 10;

type Line = { name: string; value: number };
interface Row { label: string; value: number; color: string; lines: Line[]; /** What « Autres » groups. */ group?: string; note?: string }

/** Lines of several sectors put together, the biggest first. */
function merged(items: RepItem[]): Line[] {
  const m = new Map<string, number>();
  for (const l of items.flatMap((i) => i.lines ?? [])) m.set(l.name, (m.get(l.name) ?? 0) + l.value);
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

/**
 * The legend always has an even number of rows (two columns that end level): the biggest sectors, then
 * « Autres » with the small ones and what the funds don't detail. « Tout voir » shows every sector.
 */
export function sectorRows(items: RepItem[], all: boolean): Row[] {
  const real = items.filter((i) => !i.muted && i.value > 0.005);
  const muted = items.filter((i) => i.muted && i.value > 0.005);
  const colored = real.map((i, k) => ({ label: i.label, value: i.value, note: i.note, lines: i.lines ?? [], color: k < SECTOR_PALETTE.length ? SECTOR_PALETTE[k] : `${SECTOR_PALETTE[k % SECTOR_PALETTE.length]}99` }));
  if (all) return [...colored, ...muted.map((i) => ({ label: i.label, value: i.value, note: i.note, lines: i.lines ?? [], color: OTHER }))];
  // As many sectors as fit in 10 rows, « Autres » included, with an even count (a single sector stays alone).
  const extra = (k: number) => (k < real.length || muted.length ? 1 : 0);
  let keep = real.length;
  for (let k = Math.min(real.length, MAX_ROWS); k >= 1; k--) {
    if (k + extra(k) <= MAX_ROWS && (k + extra(k)) % 2 === 0) { keep = k; break; }
  }
  const rest = [...real.slice(keep), ...muted];
  const out: Row[] = colored.slice(0, keep);
  if (rest.length) out.push({ label: 'Autres', value: rest.reduce((s, i) => s + i.value, 0), color: OTHER, lines: merged(rest), group: rest.map((i) => `${i.label} ${eur0(i.value)}`).join(' · ') });
  return out;
}

/**
 * Sectors (or sub-sectors, `sub`) as a ring on the left and their legend in two columns. Like a country on the map:
 * its figures on hover, a double-click (or Enter on its row) for the lines invested there.
 */
export default function SectorRing({ items, total, sub = false }: { items: RepItem[]; total: number; sub?: boolean }) {
  const [all, setAll] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<({ label: string } & BubbleSpot) | null>(null), [pin, setPin] = useState<({ label: string } & BubbleSpot) | null>(null);
  const rows = sectorRows(items, all || (sub && items.length <= MAX_ROWS));
  const sum = total || rows.reduce((s, r) => s + r.value, 0);
  if (sum <= 0 || !rows.length) return <p className="py-2 text-sm text-ink-faint">Rien à répartir pour l’instant.</p>;
  const top = rows.find((r) => r.color !== OTHER) ?? rows[0];
  const h = hover !== null ? rows[hover] : null;
  const hiddenCount = items.filter((i) => i.value > 0.005).length - (all ? 0 : rows.filter((r) => r.label !== 'Autres').length);
  const move = (i: number, e: React.MouseEvent) => { setHover(i); if (box.current) setTip({ label: rows[i].label, ...spotIn(box.current, e) }); };
  const leave = () => { setHover(null); setTip(null); };
  const open = (i: number, at: { clientX: number; clientY: number }) => { if (box.current && rows[i].lines.length) setPin(pin?.label === rows[i].label ? null : { label: rows[i].label, ...spotIn(box.current, at) }); };
  const bubble = pin ?? tip, shown = bubble && rows.find((r) => r.label === bubble.label);
  return (
    <div ref={box} className="ring-box relative" onKeyDown={(e) => { if (e.key === 'Escape') setPin(null); }}>
      <div className="ring-and-list">
        <div className="relative mx-auto h-[200px] w-[200px] select-none" onMouseLeave={leave}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="100%" stroke="rgb(var(--bg-card))" strokeWidth={2} isAnimationActive={false}
                onMouseMove={(_, i, e) => move(i, e)} onMouseLeave={leave} onDoubleClick={(_, i, e) => open(i, e)}>
                {rows.map((r, i) => <Cell key={r.label} fill={r.color} opacity={hover === null || hover === i ? 1 : 0.35} style={{ outline: 'none', cursor: r.lines.length ? 'pointer' : 'default' }} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-[24%] grid place-items-center text-center">
            <div className="num leading-tight">
              <div className="mx-auto max-w-[100px] truncate text-[11px] text-ink-muted">{h ? h.label : sub ? '1er sous-secteur' : '1er secteur'}</div>
              <div className={`font-display font-semibold text-ink ${!h && top.label.length > 14 ? 'text-[13px]' : 'text-[16px]'}`}>{h ? `${fr((h.value / sum) * 100, 1)}\u00a0%` : top.label}</div>
              {h && <div className="text-[11px] text-ink-muted">{eur0(h.value)}</div>}
            </div>
          </div>
        </div>
        <ul className="num list-pairs select-none text-[13.5px]" onMouseLeave={leave}>
          {rows.map((r, i) => (
            <li key={r.label} onMouseMove={(e) => move(i, e)} onDoubleClick={(e) => open(i, e)}
              {...(r.lines.length ? { tabIndex: 0, role: 'button', 'aria-expanded': pin?.label === r.label, onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); open(i, { clientX: b.left + 40, clientY: b.bottom - 10 });
              } } : {})}
              className={`flex items-center justify-between gap-3 py-2 border-line-soft ${r.lines.length ? 'cursor-pointer' : ''} ${pin?.label === r.label || (!pin && hover === i) ? 'bg-bg-hover' : ''}`}>
              <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} /><span className="flex min-w-0 flex-wrap items-baseline gap-x-2 leading-snug text-ink">{r.label}{sub && r.note && <span className="text-[12.5px] text-ink-muted">{r.note}</span>}</span></span>
              <b className="shrink-0 font-semibold text-ink">{fr((r.value / sum) * 100, 1)}&nbsp;%</b>
            </li>
          ))}
        </ul>
      </div>
      {bubble && shown && <LinesBubble label={shown.label} value={shown.value} total={sum} lines={shown.lines} note={shown.group ? `Regroupe : ${shown.group}` : undefined} spot={bubble} pinned={!!pin} onClose={() => setPin(null)} />}
      {(hiddenCount > 0 || all) && !(sub && rows.length <= MAX_ROWS && !all) && (
        <button onClick={() => setAll(!all)} className="mt-2 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${items.filter((i) => i.value > 0.005).length} ${sub ? 'lignes' : 'secteurs'}) ›`}</button>
      )}
    </div>
  );
}
