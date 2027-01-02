import { useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { RepItem } from '@/components/Repartition';
import { usePinClose } from '@/usePinClose';
import LinesBubble, { spotIn, type BubbleSpot } from '@/components/LinesBubble';
import { eur0, fr } from '@/format';

/** « Terre douce »: blues, terracotta, ochre and sage, matched to the page's brown and blue (chosen with Aubin, 1.9.0). */
export const SECTOR_PALETTE = ['#24566f', '#c0703f', '#5b93ad', '#d9a441', '#a66b8f', '#6f8f5a', '#8a5a3c', '#b9c7cf', '#9aa86f'];
const OTHER = '#d8cfc0';
/** The 11 sectors and what the funds leave out: « Autres » never hides a real sector there. */
const MAX_ROWS = 12;
/** Sub-sectors shown under each sector before « Tout voir ». */
const TOP_SUBS = 3;

type Line = { name: string; value: number };
interface Row { label: string; value: number; color: string; lines: Line[]; /** What « Autres » groups. */ group?: string; note?: string; subs: NonNullable<RepItem['subs']> }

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
  const colored = real.map((i, k) => ({ label: i.label, value: i.value, note: i.note, lines: i.lines ?? [], subs: i.subs ?? [], color: k < SECTOR_PALETTE.length ? SECTOR_PALETTE[k] : `${SECTOR_PALETTE[k % SECTOR_PALETTE.length]}99` }));
  if (all) return [...colored, ...muted.map((i) => ({ label: i.label, value: i.value, note: i.note, lines: i.lines ?? [], subs: i.subs ?? [], color: OTHER }))];
  // As many sectors as fit in 12 rows, « Autres » included, with an even count (a single sector stays alone).
  const extra = (k: number) => (k < real.length || muted.length ? 1 : 0);
  let keep = real.length;
  for (let k = Math.min(real.length, MAX_ROWS); k >= 1; k--) {
    if (k + extra(k) <= MAX_ROWS && (k + extra(k)) % 2 === 0) { keep = k; break; }
  }
  const rest = [...real.slice(keep), ...muted];
  const out: Row[] = colored.slice(0, keep);
  if (rest.length === 1 && rest[0].muted) out.push({ label: rest[0].label, value: rest[0].value, note: rest[0].note, lines: rest[0].lines ?? [], subs: [], color: OTHER });
  else if (rest.length) out.push({ label: 'Autres', value: rest.reduce((s, i) => s + i.value, 0), color: OTHER, lines: merged(rest), subs: [], group: rest.map((i) => `${i.label} ${eur0(i.value)}`).join(' · ') });
  return out;
}

/**
 * Sectors (or sub-sectors, `sub`) as a ring on the left and their legend in two columns. Like a country on the map:
 * its figures on hover, a double-click (or Enter on its row) for the lines invested there.
 * `detail`: the sub-sectors (`subs`) listed under each sector, with the same bubble. A pinned bubble closes when the mouse leaves.
 */
export default function SectorRing({ items, total, sub = false, detail = false }: { items: RepItem[]; total: number; sub?: boolean; detail?: boolean }) {
  const [all, setAll] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<({ label: string; sub?: string } & BubbleSpot) | null>(null), [pin, setPin] = useState<({ label: string; sub?: string } & BubbleSpot) | null>(null);
  const { keep, soon } = usePinClose(() => setPin(null));
  const rows = sectorRows(items, detail || all || (sub && items.length <= MAX_ROWS));
  const sum = total || rows.reduce((s, r) => s + r.value, 0);
  if (sum <= 0 || !rows.length) return <p className="py-2 text-sm text-ink-faint">Rien à répartir pour l’instant.</p>;
  const top = rows.find((r) => r.color !== OTHER) ?? rows[0];
  const h = hover !== null ? rows[hover] : null;
  const subCount = items.reduce((n, i) => n + (i.subs?.length ?? 0), 0);
  const hiddenCount = detail ? items.filter((i) => (i.subs?.length ?? 0) > TOP_SUBS).length : items.filter((i) => i.value > 0.005).length - (all ? 0 : rows.filter((r) => r.label !== 'Autres').length);
  const pinned = (label: string, s?: string) => pin?.label === label && pin.sub === s;
  const move = (i: number, e: React.MouseEvent, s?: string) => {
    setHover(i); if (pinned(rows[i].label, s)) keep();
    if (box.current) setTip({ label: rows[i].label, sub: s, ...spotIn(box.current, e) });
  };
  const leave = () => { setHover(null); setTip(null); soon(); };
  const open = (i: number, at: { clientX: number; clientY: number }, s?: string) => {
    if (!box.current || !rows[i].lines.length) return;
    keep(); setPin(pinned(rows[i].label, s) ? null : { label: rows[i].label, sub: s, ...spotIn(box.current, at) });
  };
  // What a line of the legend (a sector, or a sub-sector `s`) does with the mouse and the keyboard.
  const acts = (i: number, s?: string) => ({
    onMouseMove: (e: React.MouseEvent) => move(i, e, s), onMouseLeave: leave, onDoubleClick: (e: React.MouseEvent) => open(i, e, s),
    ...(rows[i].lines.length ? { tabIndex: 0, role: 'button', 'aria-expanded': pinned(rows[i].label, s), onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); open(i, { clientX: b.left + 40, clientY: b.bottom - 10 }, s);
    } } : {}),
  });
  const bubble = pin ?? tip, row = bubble && rows.find((r) => r.label === bubble.label), part = bubble?.sub ? row?.subs.find((s) => s.name === bubble.sub) : undefined;
  const shown = row && (bubble?.sub ? part && { label: part.name, value: part.value, lines: part.lines, note: row.label } : { label: row.label, value: row.value, lines: row.lines, note: row.group ? `Regroupe : ${row.group}` : undefined });
  const lit = (label: string, s?: string) => (pinned(label, s) || (!pin && tip?.label === label && tip.sub === s) ? 'bg-bg-hover' : '');
  const name = (r: Row) => <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} /><span className="flex min-w-0 flex-wrap items-baseline gap-x-2 leading-snug text-ink">{r.label}{sub && r.note && <span className="text-[12.5px] text-ink-muted">{r.note}</span>}</span></span>;
  const share = (v: number) => <b className="shrink-0 font-medium text-ink">{fr((v / sum) * 100, 1)}&nbsp;%</b>;
  return (
    <div ref={box} className="ring-box relative" onKeyDown={(e) => { if (e.key === 'Escape') setPin(null); }}>
      <div className={`ring-and-list ${detail ? 'ring-over' : ''}`}>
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
              <div className="mx-auto max-w-[100px] truncate text-[11px] text-ink-muted">{h ? h.label : sub && !detail ? '1er sous-secteur' : '1er secteur'}</div>
              <div className={`font-display font-semibold text-ink ${!h && top.label.length > 14 ? 'text-[13px]' : 'text-[16px]'}`}>{h ? `${fr((h.value / sum) * 100, 1)}\u00a0%` : top.label}</div>
              {h && <div className="text-[11px] text-ink-muted">{eur0(h.value)}</div>}
            </div>
          </div>
        </div>
        <ul className="num list-pairs select-none text-[13.5px]" onMouseLeave={leave}>
          {rows.map((r, i) => (
            <li key={r.label} data-sector={r.label} {...(detail ? {} : acts(i))}
              className={`${detail ? '' : `flex items-center justify-between gap-3 ${pin?.label === r.label || (!pin && hover === i) ? 'bg-bg-hover' : ''}`} py-2 border-line-soft ${r.lines.length ? 'cursor-pointer' : ''}`}>
              {detail ? <>
                <div {...acts(i)} className={`flex items-center justify-between gap-3 ${lit(r.label)}`}>{name(r)}{share(r.value)}</div>
                {r.subs.slice(0, all ? undefined : TOP_SUBS).map((l) => (
                  <div key={l.name} data-sub={l.name} {...acts(i, l.name)} className={`flex justify-between gap-3 py-px pl-[18px] text-[12.5px] text-ink-muted ${lit(r.label, l.name)}`}><span className="min-w-0 truncate">{l.name}</span><span className="shrink-0">{fr((l.value / sum) * 100, 1)}&nbsp;%</span></div>
                ))}
              </> : <>{name(r)}{share(r.value)}</>}
            </li>
          ))}
        </ul>
      </div>
      {bubble && shown && <LinesBubble label={shown.label} value={shown.value} total={sum} lines={shown.lines} note={shown.note} spot={bubble} pinned={!!pin} onClose={() => setPin(null)} onEnter={keep} onLeave={soon} />}
      {(hiddenCount > 0 || all) && !(sub && !detail && rows.length <= MAX_ROWS && !all) && (
        <button onClick={() => setAll(!all)} className="mt-2 text-[12.5px] font-medium text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${detail ? `${subCount} sous-secteurs` : `${items.filter((i) => i.value > 0.005).length} ${sub ? 'lignes' : 'secteurs'}`}) ›`}</button>
      )}
    </div>
  );
}
