import Loading from '@/components/Loading';
import type { TabId } from '@/components/Sidebar';
import type { Zone } from '@/sectorRotation';
import { SECTOR_FUNDS } from '@/sectorFunds';
import { openSectors } from '@/sectorsOpen';
import { useDayMoves, useWeekMoves, type ShortMoves } from '@/useShortMoves';
import { dayMonth } from '@/chartDates';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { signed } from '@/components/sectors/RotationMap';
import SubBars from '@/components/sectors/SubBars';

function ZoneMoves({ zone, week, moves, failed, go }: { zone: Zone; week: boolean; moves: ShortMoves | null; failed: boolean; go?: (t: TabId) => void }) {
  const label = SECTOR_FUNDS[zone].label;
  // « Secteurs » has no « today »: it opens on its shortest period.
  const open = (key = '') => { openSectors(zone, '1S', key); go?.('sectors'); };
  if (!moves && !failed) return <Loading text={`${label} : lecture des cours…`} rows={4} />;
  if (!moves) return <p className="text-[13px] text-ink-muted">{label} : cours non lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>;
  const { big, rows } = moves, first = big[0], last = big[big.length - 1];
  const shown = rows && [...rows.filter((r) => r.gap > 0).slice(0, 3), ...rows.filter((r) => r.gap < 0).slice(-3)];
  return (
    <section aria-label={label} className="min-w-0">
      <div className="num flex items-baseline justify-between border-b border-line pb-1.5">
        <h3 className="text-[13.5px] font-semibold text-ink">{label} <span className="ml-1 font-normal text-ink-muted">tout le marché {signed(moves.pct)}{'\u00a0'}%</span></h3>
        <span className="text-xs text-ink-muted">{week ? `depuis lundi ${dayMonth(moves.date)}` : `séance du ${dayMonth(moves.date)}`}</span>
      </div>
      {first && last && <p className="num my-2 px-2 text-[13px] text-ink">Grand secteur en tête : <b className="font-semibold">{first.name} {signed(first.gap)}</b>. En queue : <b className="font-semibold">{last.name} {signed(last.gap)}</b>.</p>}
      {!shown ? <Loading text="Lecture du détail…" className="px-2 py-2" /> : <SubBars rows={shown} max={Math.max(1, ...shown.map((r) => Math.abs(r.gap)))} onPick={open} />}
      <button type="button" onClick={() => open()} className="mt-2 px-2 text-[12.5px] font-semibold text-brand hover:underline">Voir tous les secteurs ›</button>
    </section>
  );
}
interface Props { zone: Zone; go?: (t: TabId) => void }
const DayZone = (p: Props) => <ZoneMoves {...p} week={false} {...useDayMoves(p.zone)} />;
const WeekZone = (p: Props) => <ZoneMoves {...p} week {...useWeekMoves(p.zone)} />;

/** The short version of « Secteurs » for « Marché du jour » and « de la semaine »: same funds, same names, only what moved the most. */
export default function MarketSectors({ week, go }: { week: boolean; go?: (t: TabId) => void }) {
  const Part = week ? WeekZone : DayZone;
  return (
    <section aria-label="Secteurs devant et derrière" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <h2 className="text-[15px] font-semibold text-ink">Les secteurs devant et derrière {week ? 'depuis lundi' : 'aujourd’hui'}</h2>
      <p className="mb-3 text-[13px] text-ink-muted">Écart de prix avec le marché, en points : cela mesure des cours, pas des achats. Clique sur une ligne pour voir sa courbe dans Secteurs.</p>
      <div className="grid gap-x-8 gap-y-5 [grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))]">{(['europe', 'us'] as Zone[]).map((z) => <Part key={z} zone={z} go={go} />)}</div>
    </section>
  );
}
