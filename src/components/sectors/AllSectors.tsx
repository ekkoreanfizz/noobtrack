import { useEffect } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import { MOVE_LABEL, type PeriodDef, type SectorView } from '@/sectorMoves';
import { subKey, type SubLine } from '@/useSubSectors';
import { signed } from '@/components/sectors/RotationMap';
import { CurveOf } from '@/components/sectors/SectorCurve';
import SubBars from '@/components/sectors/SubBars';

/** Everything in one place: the 11 sectors, best first, each with all it holds. A click on a line opens its curve. */
export default function AllSectors({ view, subs, period, picked, onPick }: { view: SectorView; subs: SubLine[] | null; period: PeriodDef; picked: string | null; onPick: (key: string | null) => void }) {
  const gapOf = (l: SubLine) => l.gaps[period.id]?.gap;
  // One scale for the whole page, so that two bars can be compared from one card to another.
  const max = Math.max(1, ...(subs ?? []).map((l) => Math.abs(gapOf(l) ?? 0)));
  const lines = view.lines.filter((l) => l.gaps[period.id]).sort((a, b) => b.gaps[period.id]!.gap - a.gaps[period.id]!.gap);
  const open = subs?.find((l) => subKey(l) === picked);
  // Coming from « Les plus gros mouvements »: straight to the line that was clicked.
  useEffect(() => { if (picked) document.getElementById(`sous-secteur-${picked}`)?.scrollIntoView({ block: 'center' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const under = open && (
    <div className="px-2 pb-3 pt-1">
      <CurveOf pts={open.pts} market={view.market} period={period} name={open.sub.name} />
      <p className="text-[12px] text-ink-muted">D’après : {open.sub.label}.{open.gaps[period.id]?.move ? ` Mouvement : ${MOVE_LABEL[open.gaps[period.id]!.move!].toLowerCase()}.` : ''}</p>
    </div>
  );
  return (
    <section aria-label="Tout le détail">
      <p className="mb-3 text-[13px] text-ink-muted">Écart avec le marché {period.now}, en points, du secteur le plus devant au plus derrière. Clique sur une ligne pour voir sa courbe et les entreprises suivies.</p>
      <div className="gap-4 lg:columns-2 min-[1800px]:columns-3">
        {lines.map((l) => {
          const gap = l.gaps[period.id]!.gap;
          const rows = (subs ?? []).filter((s) => s.sector === l.name && gapOf(s) !== undefined).sort((a, b) => gapOf(b)! - gapOf(a)!)
            .map((s) => ({ key: subKey(s), name: s.sub.name, hint: s.sub.label, gap: gapOf(s)! }));
          return (
            <section key={l.name} aria-label={SECTORS[l.name].short} className={`${DASH_FRAME} mb-4 break-inside-avoid px-3 py-3`}>
              <div className="num mb-1 flex items-baseline justify-between border-b border-line-soft px-2 pb-2">
                <h2 className="text-[15px] font-semibold text-ink">{SECTORS[l.name].short}</h2>
                <span className="text-[12.5px] text-ink-muted">secteur entier <b className={`ml-1 text-[15px] font-medium ${gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>{signed(gap)}</b></span>
              </div>
              {rows.length ? <SubBars rows={rows} max={max} picked={picked} onPick={(k) => onPick(k === picked ? null : k)} under={under} />
                : <p className="px-2 py-1 text-[13px] text-ink-muted">{subs ? 'Cours du détail non lus.' : 'Lecture des cours…'}</p>}
            </section>
          );
        })}
      </div>
    </section>
  );
}
