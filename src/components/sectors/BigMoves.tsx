import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import type { PeriodDef } from '@/sectorMoves';
import { subKey, type SubLine } from '@/useSubSectors';
import SubBars, { type SubRow } from '@/components/sectors/SubBars';

/** What the big sectors hide: the five sub-sectors furthest ahead of the market and the five furthest behind. */
export default function BigMoves({ subs, period, onOpen, tall = false }: { tall?: boolean; subs: SubLine[] | null; period: PeriodDef; onOpen: (key: string | null) => void }) {
  const rows: SubRow[] = (subs ?? []).flatMap((l) => {
    const g = l.gaps[period.id];
    return g ? [{ key: subKey(l), name: l.sub.name, hint: l.sub.label, of: SECTORS[l.sector].short, gap: g.gap }] : [];
  }).sort((a, b) => b.gap - a.gap);
  const sides = [{ title: 'Les plus devant', rows: rows.filter((r) => r.gap > 0).slice(0, 5) }, { title: 'Les plus derrière', rows: rows.filter((r) => r.gap < 0).slice(-5).reverse() }];
  const max = Math.max(1, ...sides.flatMap((s) => s.rows.map((r) => Math.abs(r.gap))));
  return (
    <section aria-label="Les plus gros mouvements" className={`${DASH_FRAME} px-4 py-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Les plus gros mouvements</h2>
        </div>
        <button type="button" onClick={() => onOpen(null)} className="rounded-lg border border-line px-3 py-1 text-[12.5px] text-ink-muted hover:bg-bg-hover hover:text-ink">Tout voir</button>
      </div>
      {!rows.length ? <p className="py-3 text-[13px] text-ink-muted">{subs ? 'Les cours du détail n’ont pas pu être lus.' : 'Lecture des cours…'}</p> : (
        <div className={`mt-3 grid gap-x-8 gap-y-3 ${tall ? '' : 'md:grid-cols-2'}`}>
          {sides.map((s) => (
            <div key={s.title}>
              <h3 className="mb-1 px-2 text-[12.5px] text-ink-muted">{s.title}</h3>
              {s.rows.length ? <SubBars rows={s.rows} max={max} plain={tall} onPick={onOpen} /> : <p className="px-2 text-[13px] text-ink-muted">Aucun.</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
