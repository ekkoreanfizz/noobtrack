import { useState } from 'react';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import SectorRing from '@/components/portfolio/SectorRing';
import { eur0, fr } from '@/format';
import { tiles } from '@/portfolioTiles';
import { useLocalStorage } from '@/useLocalStorage';

interface Item { key: string; label: string; value: number; /** Gain since the purchase, in %. Null for cash and small lines together. */ gain: number | null; group?: string }
const W = 1090, H = 400;
/** Below this share, a tile is too small for a name: these lines are put together. */
const SMALL = 0.015;

function itemsOf(positions: ComputedPosition[], cash: number): Item[] {
  const by = new Map<string, { label: string; value: number; cost: number }>();
  for (const p of positions) {
    if (p.value <= 0.005) continue;
    const k = p.isin || p.ticker, o = by.get(k) ?? { label: p.name, value: 0, cost: 0 };
    by.set(k, { label: o.label, value: o.value + p.value, cost: o.cost + p.cost });
  }
  const total = [...by.values()].reduce((s, l) => s + l.value, 0) + cash;
  const lines = [...by].map(([key, l]): Item => ({ key, label: l.label, value: l.value, gain: l.cost > 0 ? (l.value / l.cost - 1) * 100 : null })).sort((a, b) => b.value - a.value);
  const small = lines.filter((l) => l.value / total < SMALL), big = small.length > 1 ? lines.filter((l) => !small.includes(l)) : lines;
  const out = [...big];
  if (cash > 0.005) out.push({ key: 'cash', label: 'Liquidités', value: cash, gain: null });
  if (small.length > 1) out.push({ key: 'small', label: `${small.length} petites lignes`, value: small.reduce((s, l) => s + l.value, 0), gain: null, group: small.map((l) => l.label).join(', ') });
  return out.sort((a, b) => b.value - a.value);
}

const signed = (g: number, dec = 1) => `${g >= 0 ? '+' : '−'}${fr(Math.abs(g), dec)}\u00a0%`;

/** The whole portfolio, one tile per line (or as a ring): the bigger the line, the bigger its tile; green in gain, red in loss. */
export default function PortfolioCard({ positions, cash, onOpen }: { positions: ComputedPosition[]; cash: number; onOpen: (p: ComputedPosition) => void }) {
  const [look, setLook] = useLocalStorage<{ ring: boolean }>('noobtrack-portefeuille-vue', { ring: false });
  const [hover, setHover] = useState<string | null>(null);
  const items = itemsOf(positions, cash), total = items.reduce((s, i) => s + i.value, 0), boxes = tiles(items.map((i) => i.value), W, H);
  if (!items.length) return null;
  return (
    <DashCard label="Ton portefeuille" className="col-span-full">
      <DashTitle title="Ton portefeuille" right={<span className="flex items-center gap-4 text-[12.5px] text-ink-muted">
        {!look.ring && <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-gain/60" />en gain</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-accent-red/60" />en perte</span>
        </span>}
        <span role="radiogroup" aria-label="Affichage du portefeuille" className="flex shrink-0 rounded-full bg-bg-hover p-[3px]">
          {[false, true].map((ring) => <button key={String(ring)} type="button" role="radio" aria-checked={look.ring === ring} onClick={() => setLook({ ring })} className={`rounded-full px-3 py-1 text-[12.5px] ${look.ring === ring ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{ring ? 'Camembert' : 'Cases'}</button>)}
        </span>
      </span>} />
      {look.ring ? <div className="mt-4"><SectorRing items={items.map((i) => ({ label: i.label, value: i.value, muted: i.key === 'cash' || i.key === 'small' }))} total={total} lines /></div> : (
        <div className="num relative -mx-[3px] mt-3" style={{ height: H }} onMouseLeave={() => setHover(null)}>
          {items.map((i, k) => {
            const b = boxes[k], tiny = b.w < 105 || b.h < 62, large = b.w * b.h > 60000, narrow = b.w < 72;
            const mid = b.x + b.w / 2, side = mid < 130 ? 'left-1' : mid > W - 130 ? 'right-1' : 'left-1/2 -translate-x-1/2';
            const p = positions.find((x) => (x.isin || x.ticker) === i.key);
            const bg = i.gain === null ? 'rgb(var(--cash) / 0.22)' : `rgb(var(--${i.gain >= 0 ? 'gain' : 'accent-red'}) / ${0.12 + Math.min(1, Math.abs(i.gain) / 40) * 0.42})`;
            return (
              <button key={i.key} type="button" onMouseEnter={() => setHover(i.key)} onClick={() => p && onOpen(p)} className="absolute p-[3px]" style={{ left: `${(b.x / W) * 100}%`, top: b.y, width: `${(b.w / W) * 100}%`, height: b.h }}>
                <span className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-xl text-left text-ink ${tiny ? 'px-2 py-1.5' : 'p-3'} ${hover === i.key ? 'ring-2 ring-brand' : ''}`} style={{ background: bg }}>
                  <span className={`line-clamp-2 font-medium leading-tight ${tiny ? 'text-[11.5px]' : 'text-[13.5px]'}`}>{i.label}</span>
                  {i.gain !== null && <span className={`whitespace-nowrap font-semibold leading-none ${tiny ? 'text-[12.5px]' : large ? 'text-[28px]' : 'text-[18px]'}`}>{signed(i.gain, narrow ? 0 : 1)}</span>}
                </span>
                {hover === i.key && <span role="tooltip" className={`pointer-events-none absolute z-10 block whitespace-nowrap rounded-xl border border-line-strong/60 bg-bg-card px-3.5 py-2.5 text-left text-[13px] text-ink-muted shadow-lg ${side} ${b.y + b.h / 2 < H / 2 ? 'top-[calc(100%-6px)]' : 'bottom-[calc(100%-6px)]'}`}>
                  <b className="block font-semibold text-ink">{i.label}</b><span className="mt-0.5 block">{fr((i.value / total) * 100, 1)}{'\u00a0'}% du portefeuille · {eur0(i.value)}</span>{i.group && <span className="block">{i.group}</span>}
                </span>}
              </button>
            );
          })}
        </div>
      )}
    </DashCard>
  );
}
