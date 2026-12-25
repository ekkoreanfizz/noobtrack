import Unfold from '@/components/Unfold';
import { Fragment, useCallback, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { openHint, type RepItem } from '@/components/Repartition';
import LinesBlock, { linesRowProps } from '@/components/LinesBlock';

// No grey in the palette: grey is kept for "Autres" and "Non renseigné", so they never look like a real slice.
const PALETTE = ['--brand', '--accent-blue', '--accent-teal', '--accent-amber', '--accent-violet', '--gain', '--accent-red'];
// Past 7 slices: lighter tints of the same colours (still never grey).
export const colorAt = (k: number) => (k < PALETTE.length ? `rgb(var(${PALETTE[k]}))` : `rgb(var(${PALETTE[(k + 1) % PALETTE.length]}) / 0.5)`);

/** Breakdown as a ring with its legend (label, amount, share). Grey for "Autres" / "Non renseigné". */
/** Ring size for n slices: 150 px for a few, up to 210 px for a dozen, so a long legend doesn't dwarf it. */
export const ringFor = (n: number) => Math.round(Math.min(210, Math.max(150, n * 18)));

/** `ring` forces the size, e.g. to match a ring in the card next to it. */
export default function Donut({ items, total, ring: forced }: { items: RepItem[]; total?: number; ring?: number }) {
  const colors = useChartColors();
  // The slice under the mouse (on the ring or on its legend line): shown in the middle of the ring.
  const [hover, setHover] = useState<number | null>(null);
  // The grouped line ("Autres (n)") open in the legend, with what it holds.
  const [open, setOpen] = useState<string | null>(null);
  // The item whose lines are shown (click on its row or slice), like the countries map.
  const [pin, setPin] = useState<string | null>(null);
  const hasLines = items.some((i) => i.lines?.length);
  // When a name would be cut ("Technolo…"), the amount in € leaves the legend (it stays in the middle of the
  // ring on hover) so that every name shows in full. It comes back if the legend gets wider again.
  const [narrow, setNarrow] = useState(false);
  const ro = useRef<ResizeObserver | null>(null);
  const cutAt = useRef(0);
  const legendRef = useCallback((el: HTMLUListElement | null) => {
    ro.current?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      const w = el.clientWidth;
      if (cutAt.current) { if (w > cutAt.current + 60) { cutAt.current = 0; setNarrow(false); } return; }
      const cut = [...el.querySelectorAll<HTMLElement>('[data-name]')].some((n) => n.scrollWidth > n.clientWidth + 1);
      if (cut) { cutAt.current = w; setNarrow(true); }
    };
    ro.current = new ResizeObserver(() => requestAnimationFrame(check));
    ro.current.observe(el);
  }, []);
  const sum = total ?? items.reduce((s, i) => s + i.value, 0);
  if (sum <= 0) return <p className="py-2 text-sm text-ink-faint">Rien à répartir pour l’instant.</p>;
  let k = 0;
  let m = 0;
  // Grey slices: the first one ("Autres") full, the next one ("Non renseigné") lighter.
  const data = items.filter((i) => i.value > 0.005).map((i) => ({ ...i, color: i.muted ? `rgb(var(--cash) / ${m++ === 0 ? 1 : 0.45})` : colorAt(k++) }));
  const ring = forced ?? ringFor(data.length);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="relative shrink-0" style={{ width: ring, height: ring }} onMouseLeave={() => setHover(null)}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="58%" outerRadius="100%" stroke={colors.pieStroke} strokeWidth={2} isAnimationActive={false}
              onMouseEnter={(_, i) => setHover(i)} onMouseLeave={() => setHover(null)}
              onClick={(_, idx) => { const d = data[idx]; if (d && !d.children?.length && d.lines?.length) setPin(pin === d.label ? null : d.label); }}>
              {data.map((d, i) => <Cell key={d.label} fill={d.color} opacity={hover === null || hover === i ? 1 : 0.35} style={{ outline: 'none', cursor: d.lines?.length ? 'pointer' : 'default' }} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-[22%] grid place-items-center text-center">
          {hover !== null && data[hover] ? (
            <div className="num leading-tight">
              <div className="mx-auto max-w-[96px] truncate text-[11px] text-ink-muted" title={data[hover].label}>{data[hover].label}</div>
              <div className="text-[15px] font-semibold text-ink">{fr((data[hover].value / sum) * 100, 1)}&nbsp;%</div>
              <div className="text-[11px] text-ink-muted">{eur0(data[hover].value)}</div>
            </div>
          ) : (
            <div className="num leading-tight">
              <div className="text-[11px] text-ink-muted">Total</div>
              <div className="text-[13px] font-semibold text-ink">{eur0(sum)}</div>
            </div>
          )}
        </div>
      </div>
      <ul ref={legendRef} className="num min-w-[180px] max-w-[420px] flex-1 space-y-0.5 text-[13px]" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => {
          const kids = d.children?.length ? d.children : null;
          const isOpen = !!kids && open === d.label;
          const toggle = () => setOpen(isOpen ? null : d.label);
          return (
            <Fragment key={d.label}>
              <li onMouseEnter={() => setHover(i)} data-item={d.label}
                {...(kids ? { role: 'button', tabIndex: 0, 'aria-expanded': isOpen, title: openHint(isOpen, kids.length), onClick: toggle,
                  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } } }
                  : d.lines?.length ? linesRowProps(d.label, pin === d.label, () => setPin(pin === d.label ? null : d.label)) : {})}
                className={`-mx-1.5 flex select-none items-center gap-2 rounded-md px-1.5 py-0.5 transition ${kids || d.lines?.length ? 'cursor-pointer' : ''} ${pin === d.label ? 'bg-bg-hover' : ''} ${hover === i ? 'bg-bg-hover' : ''} ${hover !== null && hover !== i ? 'opacity-60' : ''}`}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />
                <span className={`flex min-w-0 flex-1 items-center gap-1 ${d.muted ? 'text-ink-muted' : 'text-ink'}`}>
                  <span data-name className={narrow ? 'whitespace-nowrap' : 'truncate'}>{d.label}</span>
                  {kids && <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />}
                </span>
                {!narrow && <span className="text-ink-muted">{eur0(d.value)}</span>}
                <span className="w-12 text-right text-ink">{fr((d.value / sum) * 100, 1)}&nbsp;%</span>
              </li>
              {d.lines?.length ? <li><Unfold open={pin === d.label}><LinesBlock label={d.label} lines={d.lines} note={d.note} onClose={() => setPin(null)} /></Unfold></li> : null}
              {kids && <li><Unfold open={isOpen}><ul>{kids.map((c) => (
                <li key={`${d.label}-${c.label}`} onMouseEnter={() => setHover(i)} className={`-mx-1.5 ml-1 flex items-center gap-2 border-l border-line py-0.5 pl-4 pr-1.5 text-[12px] ${hover !== null && hover !== i ? 'opacity-60' : ''}`}>
                  <span className="min-w-0 flex-1 truncate text-ink-muted" title={c.label}>{c.label}</span>
                  <span className="text-ink-muted">{eur0(c.value)}</span>
                  <span className="w-12 text-right text-ink-muted">{fr((c.value / sum) * 100, 1)}&nbsp;%</span>
                </li>
              ))}</ul></Unfold></li>}
            </Fragment>
          );
        })}
        {hasLines && <li className="pt-1 text-[11px] text-ink-faint">{narrow ? 'Survole un secteur pour son montant en €, clique pour voir tes lignes dedans.' : 'Clique sur un secteur pour voir tes lignes dedans.'}</li>}
      </ul>
    </div>
  );
}
