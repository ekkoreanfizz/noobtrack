import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { RepItem } from '@/components/Repartition';
import type { SubSector } from '@/industries';
import SubSectorList from '@/components/portfolio/SubSectorList';
import { eur0, fr } from '@/format';

/** « Terre douce »: blues, terracotta, ochre and sage, matched to the page's brown and blue (chosen with Aubin, 1.9.0). */
export const SECTOR_PALETTE = ['#24566f', '#c0703f', '#5b93ad', '#d9a441', '#a66b8f', '#6f8f5a', '#8a5a3c', '#b9c7cf', '#9aa86f'];
const OTHER = '#d8cfc0';
const MAX_ROWS = 10;

export interface Row { label: string; value: number; color: string; note?: string }

/**
 * The legend always has an even number of rows (two columns that end level): the biggest sectors, then
 * « Autres » with the small ones and what the funds don't detail. « Tout voir » shows every sector.
 */
export function sectorRows(items: RepItem[], all: boolean): Row[] {
  const real = items.filter((i) => !i.muted && i.value > 0.005);
  const muted = items.filter((i) => i.muted && i.value > 0.005);
  const colored = real.map((i, k) => ({ label: i.label, value: i.value, color: k < SECTOR_PALETTE.length ? SECTOR_PALETTE[k] : `${SECTOR_PALETTE[k % SECTOR_PALETTE.length]}99` }));
  if (all) return [...colored, ...muted.map((i) => ({ label: i.label, value: i.value, color: OTHER }))];
  // As many sectors as fit in 10 rows, « Autres » included, with an even count (a single sector stays alone).
  const extra = (k: number) => (k < real.length || muted.length ? 1 : 0);
  let keep = real.length;
  for (let k = Math.min(real.length, MAX_ROWS); k >= 1; k--) {
    if (k + extra(k) <= MAX_ROWS && (k + extra(k)) % 2 === 0) { keep = k; break; }
  }
  const rest = [...real.slice(keep), ...muted];
  const out: Row[] = colored.slice(0, keep);
  if (rest.length) out.push({ label: 'Autres', value: rest.reduce((s, i) => s + i.value, 0), color: OTHER, note: rest.map((i) => `${i.label} ${eur0(i.value)}`).join(' · ') });
  return out;
}

/** Sectors as a ring on the left and their legend in two columns. */
export default function SectorRing({ items, total, inside }: { items: RepItem[]; total: number; /** The shares' sub-sectors: when given, a second ring and the list show them. */ inside?: Map<string, SubSector[]> }) {
  const [all, setAll] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const rows = sectorRows(items, all || !!inside);
  const sum = total || rows.reduce((s, r) => s + r.value, 0);
  if (sum <= 0 || !rows.length) return <p className="py-2 text-sm text-ink-faint">Rien à répartir pour l’instant.</p>;
  const top = rows[0];
  const h = hover !== null ? rows[hover] : null;
  // Second ring: each sector's shares by sub-sector, then, very pale, what comes from the funds.
  const outer = rows.flatMap((r, row) => {
    const subs = inside?.get(r.label) ?? [], rest = r.value - subs.reduce((n, x) => n + x.value, 0);
    return [
      ...subs.map((x, k) => ({ label: `${r.label} ${x.label}`, value: x.value, color: r.color, row, shade: Math.max(0.45, 0.9 - k * 0.2) })),
      ...(rest > 0.005 ? [{ label: `${r.label} reste`, value: rest, color: r.color, row, shade: 0.18 }] : []),
    ];
  });
  const hiddenCount = items.filter((i) => i.value > 0.005).length - (all ? 0 : rows.filter((r) => r.label !== 'Autres').length);
  return (
    <div>
      <div className="ring-and-list">
        <div className="relative mx-auto h-[200px] w-[200px]" onMouseLeave={() => setHover(null)}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="value" nameKey="label" innerRadius={inside ? '56%' : '62%'} outerRadius={inside ? '77%' : '100%'} stroke="rgb(var(--bg-card))" strokeWidth={2} isAnimationActive={false}
                onMouseEnter={(_, i) => setHover(i)} onMouseLeave={() => setHover(null)}>
                {rows.map((r, i) => <Cell key={r.label} fill={r.color} opacity={hover === null || hover === i ? 1 : 0.35} style={{ outline: 'none' }} />)}
              </Pie>
              {inside && (
                <Pie data={outer} dataKey="value" nameKey="label" innerRadius="79%" outerRadius="100%" stroke="rgb(var(--bg-card))" strokeWidth={1.5} isAnimationActive={false}
                  onMouseEnter={(_, i) => setHover(outer[i].row)} onMouseLeave={() => setHover(null)}>
                  {outer.map((o) => <Cell key={o.label} fill={o.color} opacity={(hover === null || hover === o.row ? 1 : 0.35) * o.shade} style={{ outline: 'none' }} />)}
                </Pie>
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-[24%] grid place-items-center text-center">
            <div className="num leading-tight">
              <div className="mx-auto max-w-[100px] truncate text-[11px] text-ink-muted">{h ? h.label : '1er secteur'}</div>
              <div className={`font-display font-semibold ${inside ? 'text-[14px]' : 'text-[16px]'} text-ink`}>{h ? `${fr((h.value / sum) * 100, 1)}\u00a0%` : top.label}</div>
              {h && <div className="text-[11px] text-ink-muted">{eur0(h.value)}</div>}
            </div>
          </div>
        </div>
        {inside ? <SubSectorList rows={rows} sum={sum} inside={inside} onHover={setHover} /> : <ul className="num list-pairs text-[13.5px]" onMouseLeave={() => setHover(null)}>
          {rows.map((r, i) => (
            <li key={r.label} onMouseEnter={() => setHover(i)} title={r.note ? `Regroupe : ${r.note}` : `${r.label} : ${eur0(r.value)}`}
              className={`flex items-center justify-between gap-3 py-2 border-line-soft ${hover === i ? 'text-ink' : ''}`}>
              <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} /><span className="truncate text-ink">{r.label}</span></span>
              <b className="shrink-0 font-semibold text-ink">{fr((r.value / sum) * 100, 1)}&nbsp;%</b>
            </li>
          ))}
        </ul>}
      </div>
      {(hiddenCount > 0 || all) && !inside && (
        <button onClick={() => setAll(!all)} className="mt-2 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${items.filter((i) => i.value > 0.005).length} secteurs) ›`}</button>
      )}
    </div>
  );
}
