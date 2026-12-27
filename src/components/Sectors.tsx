import Loading from '@/components/Loading';
import { useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { breakdown } from '@/exposure';
import { exposurePositions } from '@/exposureLines';
import type { Zone } from '@/sectorRotation';
import { SECTOR_FUNDS } from '@/sectorFunds';
import { SECTOR_PERIODS, type SectorPeriod } from '@/sectorMoves';
import { useSectors } from '@/useSectors';
import { useSubSectors } from '@/useSubSectors';
import { useLocalStorage } from '@/useLocalStorage';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import SectorBand from '@/components/sectors/SectorBand';
import RotationMap from '@/components/sectors/RotationMap';
import SectorSheet from '@/components/sectors/SectorSheet';
import BigMoves from '@/components/sectors/BigMoves';
import { takeOpen } from '@/sectorsOpen';
import AllSectors from '@/components/sectors/AllSectors';
import SectorTable, { SectorNotes } from '@/components/sectors/SectorTable';

const btn = (on: boolean) => `rounded-lg border px-3 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;

/**
 * « Secteurs »: the 11 big sectors, which start again, which drop, and whether they are dear. One period for the
 * whole page. Prices: Yahoo Finance; valuations: State Street's fund pages. Fixed rules, no AI.
 */
export default function Sectors({ state }: { state: AppState }) {
  const [savedZone, setZone] = useLocalStorage<string>('noobtrack-secteurs-zone', 'europe');
  const [savedPeriod, setPeriod] = useLocalStorage<string>('noobtrack-secteurs-periode', '1M');
  const [picked, setPicked] = useState<string | null>(null);
  const [asked] = useState(takeOpen);
  const [detail, setDetail] = useState(asked !== null);
  const [sub, setSub] = useState<string | null>(asked || null);
  const zone: Zone = savedZone === 'us' ? 'us' : 'europe';
  const period = SECTOR_PERIODS.find((p) => p.id === savedPeriod) ?? SECTOR_PERIODS[1];
  const { view, values, failed } = useSectors(zone);

  const subs = useSubSectors(zone, view?.market);

  const shares = useMemo(() => {
    const expo = exposurePositions(computePositions(state).filter((p) => p.qty > 0 && p.value > 0), state.holdings);
    return new Map(breakdown(expo.kept, state.holdings, 'sectors').map((s) => [s.name, s.pct]));
  }, [state]);

  // Nothing picked: the sector that starts again the most, otherwise the one furthest ahead.
  const g = (n: string) => view?.lines.find((l) => l.name === n)?.gaps[period.id];
  const first = view ? [...view.lines].filter((l) => l.gaps[period.id]).sort((a, b) =>
    Number(g(b.name)!.move === 'entre') - Number(g(a.name)!.move === 'entre') || g(b.name)!.gap - g(a.name)!.gap)[0]?.name : undefined;
  const line = view?.lines.find((l) => l.name === picked) ?? view?.lines.find((l) => l.name === first);
  const show = (all: boolean, key: string | null = null) => { setDetail(all); setSub(key); };
  const choosePeriod = (p: SectorPeriod) => setPeriod(p);

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] font-semibold text-ink">Secteurs</h1>
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="flex gap-1" role="group" aria-label="Affichage">
            <button type="button" aria-pressed={!detail} onClick={() => show(false)} className={btn(!detail)}>Grands secteurs</button>
            <button type="button" aria-pressed={detail} onClick={() => show(true)} className={btn(detail)}>Tout le détail</button>
          </div>
          <div className="flex gap-1" role="group" aria-label="Période">
            {SECTOR_PERIODS.map((p) => <button key={p.id} type="button" title={p.name} aria-pressed={p.id === period.id} onClick={() => choosePeriod(p.id)} className={btn(p.id === period.id)}>{p.id}</button>)}
          </div>
          <div className="flex gap-1" role="group" aria-label="Zone">
            {(['europe', 'us'] as Zone[]).map((z) => <button key={z} type="button" aria-pressed={z === zone} onClick={() => setZone(z)} className={btn(z === zone)}>{SECTOR_FUNDS[z].label}</button>)}
          </div>
        </div>
      </div>

      {failed && <p className="rounded-lg bg-warn-bg px-4 py-3 text-[13px] text-ink">Les cours des secteurs n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>}
      {!failed && !view && <Loading text="Lecture des cours des secteurs…" className={`${DASH_FRAME} px-6 py-7`} rows={5} />}
      {view && detail && <AllSectors view={view} subs={subs} period={period} picked={sub} onPick={setSub} />}
      {view && line && !detail && (
        <>
          <SectorBand view={view} period={period} values={values} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_326px]">
            <SectorTable view={view} period={period} picked={line.name} shares={shares} values={values} onPick={setPicked} onPeriod={choosePeriod} />
            <BigMoves tall subs={subs} period={period} onOpen={(k) => show(true, k)} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <RotationMap view={view} period={period} picked={line.name} onPick={setPicked} />
            <SectorSheet view={view} period={period} line={line} values={values} onPick={setPicked} />
          </div>
          <SectorNotes view={view} values={values} />
        </>
      )}
    </div>
  );
}
