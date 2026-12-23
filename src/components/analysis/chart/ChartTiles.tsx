import type { Tile } from '@/titleChart/tiles';
import type { Palette } from '@/titleChart/palette';

/** What holds the price and what holds it back, one tile each: a click hides it on the chart. Every tile keeps the same height. */
export default function ChartTiles({ tiles, off, onToggle, c }: { tiles: Tile[]; off: (key: string) => boolean; onToggle: (key: string) => void; c: Palette }) {
  const dot = (t: Tile) => (t.color === 'both' ? `linear-gradient(${c.r} 50%, ${c.s} 50%)` : t.color === 'none' ? 'rgb(var(--line))' : `rgb(${c.fill[t.color]})`);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(182px,1fr))] gap-2.5" role="group" aria-label="Repères du graphique">
      {tiles.map((t) => {
        const hidden = t.key !== null && off(t.key);
        return (
          <button key={t.key ?? t.name} type="button" disabled={t.key === null} aria-pressed={t.key === null ? undefined : !hidden} title={t.tip} onClick={() => t.key !== null && onToggle(t.key)}
            className={`num flex h-[122px] flex-col overflow-hidden rounded-[10px] border border-line px-3 py-2 text-left ${hidden ? 'bg-bg-hover' : 'enabled:hover:bg-bg-hover'}`}>
            <span className="flex w-full items-center justify-between gap-2 whitespace-nowrap text-[12.5px] text-ink-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: dot(t) }} />{t.name}</span><b className={`text-[13.5px] font-semibold ${hidden ? 'text-ink-muted' : 'text-ink'}`}>{t.gap}</b></span>
            <span className="flex w-full items-baseline justify-between gap-2"><b className={`whitespace-nowrap text-[15px] ${hidden ? 'font-normal text-ink-muted' : 'font-semibold text-ink'}`}>{t.value}</b><span className="whitespace-nowrap text-[12px] text-ink-muted">{hidden ? 'masqué' : t.note}</span></span>
            <span className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-ink-muted">{t.why}</span>
          </button>
        );
      })}
    </div>
  );
}
