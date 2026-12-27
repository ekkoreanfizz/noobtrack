import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import type { PeriodDef, SectorView } from '@/sectorMoves';
import { signed } from '@/components/sectors/RotationMap';
import { SECTOR_ICON } from '@/components/sectors/sectorIcon';

/** Every sector around the market line: to the right it does better, to the left worse. */
export default function SectorRace({ view, period, picked, onPick }: { view: SectorView; period: PeriodDef; picked: string; onPick: (n: string) => void }) {
  const lines = view.lines.flatMap((l) => { const g = l.gaps[period.id]; return g ? [{ l, g }] : []; }).sort((a, b) => b.g.gap - a.g.gap);
  const max = Math.max(1, ...lines.map(({ g }) => Math.abs(g.gap)));
  return (
    <section aria-label="Les secteurs face au marché" className={`${DASH_FRAME} flex flex-col px-4 py-4`}>
      <h2 className="px-2 text-[15px] font-semibold text-ink">Quels secteurs font mieux que le marché ?</h2>
      <p className="mb-2 px-2 text-[13px] text-ink-muted">Points d’écart {period.now}. Clique sur un secteur pour sa fiche.</p>
      <div className="mb-1 grid grid-cols-[150px_1fr] items-end px-2">
        <span />
        <div className="grid grid-cols-2 text-[12.5px] text-ink-muted"><span className="border-r border-line-strong pr-3 text-right">Moins bien</span><span className="pl-3">Mieux</span></div>
      </div>
      <div className="num flex flex-1 flex-col justify-between">
        {lines.map(({ l, g }) => {
          const Icon = SECTOR_ICON[l.name], on = l.name === picked, up = g.gap >= 0, w = (Math.abs(g.gap) / max) * 76, v = l.value?.verdict;
          return (
            <button key={l.name} type="button" aria-pressed={on} onClick={() => onPick(l.name)} className={`grid min-h-[42px] w-full grid-cols-[150px_1fr] items-center rounded-xl px-2 text-left ${on ? 'bg-bg-hover/80' : 'hover:bg-bg-hover/40'}`}>
              <span className="flex items-center gap-2.5">
                <Icon size={17} strokeWidth={1.8} className={on ? 'text-brand' : 'text-ink-muted'} aria-hidden="true" />
                <span className="leading-tight">
                  <span className={`block text-[13.5px] text-ink ${on ? 'font-semibold' : 'font-medium'}`}>{SECTORS[l.name].short}</span>
                  {(v === 'bas' || v === 'haut') && <span className="block text-[11.5px] text-ink-muted">{v === 'bas' ? 'moins cher' : 'plus cher'}</span>}
                </span>
              </span>
              <span className="relative h-full">
                <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                <span className={`absolute top-1/2 h-[18px] -translate-y-1/2 ${up ? 'left-1/2 rounded-r-md bg-gain' : 'right-1/2 rounded-l-md bg-accent-red'} ${g.move === 'stable' ? 'opacity-30' : on ? 'opacity-90' : 'opacity-60'}`} style={{ width: `${w / 2}%` }} />
                <span className={`absolute top-1/2 -translate-y-1/2 text-[13px] font-semibold text-ink ${up ? 'pl-2' : 'pr-2'}`} style={up ? { left: `${50 + w / 2}%` } : { right: `${50 + w / 2}%` }}>{signed(g.gap)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
