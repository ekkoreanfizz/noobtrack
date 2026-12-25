import type { Valuable } from '@/types';
import { eur0 } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import Drawing from '@/components/valuables/Drawing';
import { gainPct, gainTone, pctText, priceDate } from '@/components/valuables/words';
import { currentValue, isStale, qty, valuablesTotals } from '@/valuables';

/** The objects standing on their shelves, one block per « rayon ». A click opens the object. */
export default function Showcase({ groups, onOpen }: { groups: { name: string; items: Valuable[] }[]; onOpen: (v: Valuable) => void }) {
  return (
    <div className="flex flex-wrap gap-4">
      {groups.map((g) => {
        const t = valuablesTotals({ valuables: g.items });
        return (
          <section key={g.name} data-glide={`rayon-${g.name}`} aria-label={g.name} className={`${DASH_FRAME} grid max-w-full grid-rows-[auto_1fr] overflow-hidden`} style={{ flex: `${g.items.length} 1 ${g.items.length * 165}px` }}>
            <div className="num flex items-baseline justify-between gap-x-3 bg-bg-hover/50 px-5 pb-1.5 pt-4">
              <h2 className="min-w-0 truncate text-lg font-semibold text-ink" title={g.name}>{g.name}</h2>
              {g.items.length > 1 && <span className="text-[14.5px] text-ink">{eur0(t.value)}{t.gainPct !== null && <span className={`ml-1.5 ${gainTone(t.gainPct)}`}>{pctText(t.gainPct)}</span>}</span>}
            </div>
            <div className={`grid ${g.items.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} min-[560px]:[grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]`}>
              {g.items.map((v) => {
                const n = qty(v), p = gainPct(v), old = isStale(v);
                return (
                  <button key={v.id} type="button" data-glide={v.id} onClick={() => onOpen(v)} title={v.note} className="group grid min-w-0 grid-rows-[142px_16px_1fr] text-center">
                    <span className="grid place-items-center bg-bg-hover/50 [align-items:end]"><Drawing v={v} className="h-[126px] max-w-[92%] transition-[translate] duration-200 group-hover:-translate-y-1" /></span>
                    <span aria-hidden className="h-4 border-b-[5px] border-[#7f5a3b] bg-[#a87c55]" />
                    <span className="num block min-w-0 px-2 pb-4 pt-2.5">
                      <b className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{v.name}{n > 1 && <span className="text-ink-muted"> ×{n}</span>}</b>
                      <span className="mt-0.5 block text-[17px] font-semibold text-ink">{eur0(currentValue(v))}{p !== null && <span className={`ml-1.5 text-sm font-normal ${gainTone(p)}`}>{pctText(p)}</span>}</span>
                      {old && <span className="block text-[13px] text-accent-amber" title="Prix de plus de six mois">{priceDate(v)}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
