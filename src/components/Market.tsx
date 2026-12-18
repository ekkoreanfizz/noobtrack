import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import DailyRecap from '@/components/DailyRecap';
import SectorRotation from '@/components/SectorRotation';
import FridayVideo from '@/components/FridayVideo';
import Readings from '@/components/Readings';
import WeekSummary from '@/components/market/WeekSummary';
import WeekBand from '@/components/market/WeekBand';
import { useWeek } from '@/useWeek';
import SessionBand from '@/components/market/SessionBand';
import Commodities from '@/components/market/Commodities';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { CustomBar, CustomBlocks, CustomButton, CustomProvider, useCustomPage } from '@/components/CustomBlocks';

const LABELS: Record<string, string> = { seance: 'La séance', semaine: 'Tes lignes depuis lundi', secteurs: 'Où va l’argent', matieres: 'Matières premières', video: 'La vidéo du vendredi', mardi: 'Le point de marché du mardi', lectures: 'Mes lectures' };

/**
 * « Marché du jour » (the session, the indices, the user's lines, where the money goes today) or, with `week`,
 * « Marché de la semaine » (the last 5 sessions, where the money went over the week, the videos and the readings).
 * Everything here is read from public sources, no AI.
 */
export default function Market({ state, week = false }: { state: AppState; week?: boolean }) {
  return week ? <WeekPage state={state} /> : <MarketPage state={state} w={null} />;
}

/** The week is read once for the band and the lines card. */
function WeekPage({ state }: { state: AppState }) {
  return <MarketPage state={state} w={useWeek(state)} />;
}

function MarketPage({ state, w }: { state: AppState; w: ReturnType<typeof useWeek> | null }) {
  const week = w !== null;
  const hasLines = useMemo(() => computePositions(state).some((p) => p.qty > 0), [state]);
  const custom = useCustomPage(week ? 'noobtrack-marche-semaine-layout' : 'noobtrack-marche-layout');
  const [picked, setPicked] = useState<string | null>(null);
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const [secDays, setSecDays] = useState(week ? 7 : 1);
  useEffect(() => setSecDays(week ? 7 : 1), [week]);
  return (
    <CustomProvider value={custom}>
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] font-semibold text-ink">{week ? 'Marché de la semaine' : 'Marché du jour'}</h1>
          <p className="text-[13px] text-ink-muted">{week ? 'Ta rétrospective depuis lundi : tes placements, les indices, les matières premières, les secteurs, les vidéos et tes lectures.' : `${today.charAt(0).toUpperCase() + today.slice(1)} · la séance, les indices et où va l’argent aujourd’hui (relus toutes les 15 minutes).`}</p>
        </div>
        <CustomButton />
      </div>
      {w ? <WeekBand week={w.week} failed={w.failed} hasLines={w.hasLines} />
        : <SessionBand state={state} picked={picked} onPick={(id) => setPicked((p) => (p === id ? null : id))} />}
      <CustomBlocks blocks={[
        { id: 'matieres', label: LABELS.matieres, node: <Commodities week={week} /> },
        ...(week ? [] : [{ id: 'seance', label: 'Tes lignes aujourd’hui', node: hasLines ? <DailyRecap state={state} page bare pickedIndex={picked} /> : (
          <section className={`${DASH_FRAME} px-5 py-4 text-[13px] text-ink-muted sm:px-6`}>
            <h2 className="text-[15px] font-semibold text-ink">La séance</h2>
            <p className="mt-1">Ajoute tes actions et tes ETF dans Investissements : tu verras ici comment ils ont bougé dans la journée et pourquoi.</p>
          </section>
        ) }]),
        ...(w ? [{ id: 'semaine', label: LABELS.semaine, node: <WeekSummary week={w.week} failed={w.failed} hasLines={w.hasLines} reading={w.reading} /> }] : []),
        { id: 'secteurs', label: LABELS.secteurs, node: <SectorRotation state={state} both days={secDays} onDays={setSecDays} locked={!week} noToday={week} /> },
      ]} />
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
        <CustomBlocks blocks={[
          // The videos sum up the week (Friday) or the fortnight (Tuesday), and the readings: all in « Marché de la semaine ».
          ...(week ? [{ id: 'video', label: LABELS.video, node: <FridayVideo state={state} /> }, { id: 'mardi', label: LABELS.mardi, node: <FridayVideo state={state} kind="mardi" /> }] : []),
          ...(week ? [{ id: 'lectures', label: LABELS.lectures, node: <Readings state={state} /> }] : []),
        ]} />
      </div>
      <CustomBar labels={LABELS} />
    </div>
    </CustomProvider>
  );
}
