import type { PeriodDef } from '@/sectorMoves';
import type { SubLine } from '@/useSubSectors';
import { signed } from '@/components/sectors/RotationMap';

/** What is inside the sector: each sub-sector's gap with the market, best first. A click shows its curve. */
export default function SubBars({ subs, period, picked, onPick }: { subs: SubLine[] | null; period: PeriodDef; picked: string | null; onPick: (name: string | null) => void }) {
  if (!subs) return <p className="py-2 text-[13px] text-ink-muted">Lecture des sous-secteurs…</p>;
  const rows = subs.flatMap((l) => { const g = l.gaps[period.id]; return g ? [{ l, gap: g.gap }] : []; }).sort((a, b) => b.gap - a.gap);
  if (!rows.length) return <p className="py-2 text-[13px] text-ink-muted">Pas de cours lus pour ses sous-secteurs.</p>;
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.gap)));
  return (
    <div className="num flex flex-col gap-0.5">
      {rows.map(({ l, gap }) => {
        const on = picked === l.sub.name, w = `${(Math.abs(gap) / max) * 50}%`;
        return (
          <button key={l.sub.name} type="button" aria-pressed={on} title={l.sub.label} onClick={() => onPick(on ? null : l.sub.name)}
            className={`grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_44px] items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] ${on ? 'bg-bg-hover/70 font-semibold' : 'hover:bg-bg-hover/40'}`}>
            <span className="truncate text-ink">{l.sub.name}</span>
            <span className="relative h-3" aria-hidden="true">
              <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
              <span className={`absolute inset-y-0 rounded-sm ${gap >= 0 ? 'left-1/2 bg-gain/75' : 'right-1/2 bg-accent-red/70'}`} style={{ width: w }} />
            </span>
            <span className={`text-right font-semibold ${gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>{signed(gap)}</span>
          </button>
        );
      })}
    </div>
  );
}
