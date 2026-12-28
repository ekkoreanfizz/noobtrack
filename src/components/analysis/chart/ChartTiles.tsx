import { F } from '@/forme';
import type { Tile } from '@/titleChart/tiles';
import { inZone, money } from '@/valuationWords';
import type { Valuation } from '@/useValuation';
import type { Palette } from '@/titleChart/palette';

/** What holds the price and what holds it back, one tile each: a click hides it on the chart. Every tile keeps the same height. */
export default function ChartTiles({ tiles, off, onToggle, c, valuation, list = false }: { tiles: Tile[]; off: (key: string) => boolean; onToggle: (key: string) => void; c: Palette; valuation?: Valuation; /** One under the other, on the side of the chart. */ list?: boolean }) {
  const dot = (t: Tile) => (t.color === 'both' ? `linear-gradient(${c.r} 50%, ${c.s} 50%)` : t.color === 'none' ? 'rgb(var(--line))' : `rgb(${c.fill[t.color]})`);
  /* Under the first support: does a usual price of the share fall there? A second reading, never a signal. */
  const first = valuation?.status === 'ok' && valuation.position && valuation.position.state !== 'none' ? tiles.find((t) => t.band) : undefined;
  const priced = (b: { lo: number; hi: number }) => inZone(valuation!.marks.filter((m) => m.on), b.lo, b.hi).map((m) => `${m.name.toLowerCase()} à ${money(m.price, valuation!.ccy)}`).join(', ') || 'aucun prix dans la zone';
  return (
    <div className={list ? '-mx-1.5 flex flex-col' : 'grid grid-cols-[repeat(auto-fit,minmax(182px,1fr))] gap-2.5'} role="group" aria-label="Repères du graphique">
      {tiles.map((t) => {
        const hidden = t.key !== null && off(t.key);
        if (list) return (
          <button key={t.key ?? t.name} type="button" disabled={t.key === null} aria-pressed={t.key === null ? undefined : !hidden} title={t.tip} onClick={() => t.key !== null && onToggle(t.key)}
            className={`num rounded-lg px-1.5 py-1.5 text-left ${hidden ? 'opacity-50' : 'enabled:hover:bg-bg-hover'}`}>
            <span className="flex items-baseline justify-between gap-2"><span className="flex items-baseline gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: dot(t) }} /><b className={`whitespace-nowrap text-[14px] font-semibold text-ink ${hidden ? 'line-through' : ''}`}>{t.value}</b></span><b className="whitespace-nowrap text-[13px] font-semibold text-ink">{t.gap}</b></span>
            <span className={`block pl-[18px] text-[12px] leading-snug text-ink-muted ${'BDFG'.includes(F() || '-') ? '!hidden' : ''}`}>{t.name}{hidden ? ' · masqué' : t.note && ` · ${t.note}`} · {t.why.replace(/^(Plafond|Plancher) : /, '').replace(/^./, (x) => x.toLowerCase())}</span>
            {!'BDFG'.includes(F() || '-') && t === first && <span className="block pl-[18px] text-[12px] leading-snug text-ink" title="Le prix habituel d’un repère de l’onglet « Prix » tombe-t-il dans cette zone ?">Valorisation : {priced(t.band!)}</span>}
          </button>
        );
        return (
          <button key={t.key ?? t.name} type="button" disabled={t.key === null} aria-pressed={t.key === null ? undefined : !hidden} title={t.tip} onClick={() => t.key !== null && onToggle(t.key)}
            className={`num flex h-[122px] flex-col overflow-hidden rounded-[10px] border border-line px-3 py-2 text-left ${hidden ? 'bg-bg-hover' : 'enabled:hover:bg-bg-hover'}`}>
            <span className="flex w-full items-center justify-between gap-2 whitespace-nowrap text-[12.5px] text-ink-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: dot(t) }} />{t.name}</span><b className={`text-[13.5px] font-semibold ${hidden ? 'text-ink-muted' : 'text-ink'}`}>{t.gap}</b></span>
            <span className="flex w-full items-baseline justify-between gap-2"><b className={`whitespace-nowrap text-[15px] ${hidden ? 'font-normal text-ink-muted' : 'font-semibold text-ink'}`}>{t.value}</b><span className="whitespace-nowrap text-[12px] text-ink-muted">{hidden ? 'masqué' : t.note}</span></span>
            <span className={`mt-0.5 ${t === first ? 'line-clamp-1' : 'line-clamp-3'} shrink-0 text-[12.5px] leading-snug text-ink-muted`}>{t.why}</span>
            {t === first && <span className="mt-1 line-clamp-2 border-t border-line pt-1 text-[12.5px] leading-snug text-ink" title="Le prix habituel d’un repère de l’onglet « Prix » tombe-t-il dans cette zone ?">Valorisation : {priced(t.band!)}</span>}
          </button>
        );
      })}
    </div>
  );
}
