import type { ReactNode } from 'react';
import { signed } from '@/components/sectors/RotationMap';

export interface SubRow { key: string; name: string; hint: string; of?: string; gap: number }

/** One line per sub-sector: its gap with the market, on a scale shared by the page (`max`). A click picks it. */
export default function SubBars({ rows, max, picked, onPick, under, plain = false }: { plain?: boolean; rows: SubRow[]; max: number; picked?: string | null; onPick: (key: string) => void; under?: ReactNode }) {
  return (
    <div className="num flex flex-col">
      {rows.map(({ key, name, hint, of, gap }) => {
        const on = picked === key, up = gap >= 0;
        return (
          <div key={key} id={`sous-secteur-${key}`}>
            <button type="button" aria-pressed={picked === undefined ? undefined : on} title={hint} onClick={() => onPick(key)}
              className={`grid w-full ${plain ? 'grid-cols-[minmax(0,1fr)_44px]' : 'grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_48px]'} items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] ${on ? 'bg-bg-hover/70 font-semibold' : 'hover:bg-bg-hover/40'}`}>
              <span className="truncate text-ink">{name}{plain && of && <span className="block truncate text-[12px] text-ink-muted">({of})</span>}{!plain && of && <>{' '}<span className="ml-0.5 text-[12px] text-ink-muted">({of})</span></>}</span>
              {!plain && <span className="relative h-3" aria-hidden="true">
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
                <span className={`absolute inset-y-0 rounded-sm ${up ? 'left-1/2 bg-gain/75' : 'right-1/2 bg-accent-red/70'}`} style={{ width: `${(Math.abs(gap) / max) * 50}%` }} />
              </span>}
              <span className={`text-right font-semibold ${up ? 'text-gain' : 'text-accent-red'}`}>{signed(gap)}</span>
            </button>
            {on && under}
          </div>
        );
      })}
    </div>
  );
}
