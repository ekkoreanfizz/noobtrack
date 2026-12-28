import type { Breadth } from '@/breadth';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { fr } from '@/format';
import { SECTORS } from '@/sectorFunds';
import { SECTOR_PERIODS, type PeriodDef, type SectorLine, type SectorView } from '@/sectorMoves';
import { signed } from '@/components/sectors/RotationMap';
import { CurveOf } from '@/components/sectors/SectorCurve';
import { SECTOR_ICON } from '@/components/sectors/sectorIcon';
import { VERDICT_HINT } from '@/components/sectors/SectorSheet';

const better = (v: number) => (v >= 0 ? 'mieux' : 'moins bien');

/** The picked sector told simply: a sentence, its curve, its companies one dot each, who carries it, dear or not. */
export default function SectorFocus({ view, period, line, share, wide: b }: { view: SectorView; period: PeriodDef; line: SectorLine; share?: number; wide?: Breadth }) {
  const info = SECTORS[line.name], g = line.gaps[period.id], Icon = SECTOR_ICON[line.name];
  const names = (l: [string, number][]) => l.map(([n]) => n).join(', ');
  const v = line.value, at = v ? 50 + Math.max(-1, Math.min(1, v.score / 40)) * 46 : 50;
  return (
    <section aria-label={`Le secteur ${info.short}`} className={`${DASH_FRAME} flex flex-col gap-4 px-5 py-5`}>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-brand text-on-brand"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
        <div>
          <h2 className="text-[19px] font-semibold leading-tight text-ink">{info.short}</h2>
          <p className="num text-[13px] text-ink-muted">{share ? `${fr(share, 0)}\u00a0% de tes titres` : 'Pas dans tes titres'}</p>
        </div>
      </div>
      {g && <p className="num text-[15px] leading-snug text-ink"><b className="font-semibold">{fr(Math.abs(g.gap), 1)} point{Math.abs(g.gap) >= 1.95 ? 's' : ''} de {g.gap >= 0 ? 'mieux' : 'moins'} que le marché</b> {period.now}{!period.before ? '' : g.before * g.gap >= 0 ? `, comme ${period.before}` : `, alors qu’il faisait ${better(g.before)} ${period.before}`}.</p>}
      <CurveOf pts={line.pts} market={view.market} period={period} name={info.short} />
      {!b && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13px]">
          <dt className="text-ink-muted">Dedans</dt><dd className="text-ink">{info.inside}</dd>
          <dt className="text-ink-muted">Le font bouger</dt><dd className="text-ink">{info.moves}</dd>
        </dl>
      )}
      {b && (
        <div>
          <p className="num mb-1.5 text-[13.5px] text-ink"><b className="font-semibold">{b.up}</b> de ses {b.total} actions montent</p>
          <div className="flex flex-wrap gap-[5px]" aria-hidden="true">{Array.from({ length: b.total }, (_, i) => <i key={i} className={`h-[9px] w-[9px] rounded-full ${i < b.up ? 'bg-brand' : 'bg-line-strong/60'}`} />)}</div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            {b.lead.length > 0 && <><dt className="text-ink-muted">Le portent</dt><dd className="text-ink">{names(b.lead.slice(0, 3))}</dd></>}
            {b.worst.length > 0 && <><dt className="text-ink-muted">Le freinent</dt><dd className="text-ink">{names(b.worst.slice(0, 3))}</dd></>}
          </dl>
        </div>
      )}
      {v && (
        <div title={VERDICT_HINT[v.verdict]}>
          <div className="relative h-2 rounded-full bg-bg-hover">{v.verdict !== 'mixte' && <i className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg-card bg-brand" style={{ left: `${at}%` }} />}</div>
          <div className="mt-1.5 flex justify-between text-[12.5px] text-ink-muted"><span>Moins cher</span><span>{v.verdict === 'mixte' ? 'Prix : on ne peut pas trancher' : 'Prix habituel'}</span><span>Plus cher</span></div>
        </div>
      )}
      <div className="num mt-auto grid grid-cols-5 border-t border-line pt-3 text-center text-[13px]">
        {SECTOR_PERIODS.map((p) => { const x = line.gaps[p.id]?.gap; return <div key={p.id}><div className="text-[12px] text-ink-muted">{p.id}</div><div className={p.id === period.id ? 'font-semibold text-ink' : 'text-ink'}>{x === undefined ? '—' : signed(x)}</div></div>; })}
      </div>
    </section>
  );
}
