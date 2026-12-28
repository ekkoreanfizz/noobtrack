import { FIRST } from '@/format';
import { useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import DailyRecap from '@/components/DailyRecap';
import MarketSectors from '@/components/market/MarketSectors';
import VideoWeek from '@/components/market/VideoWeek';
import type { TabId } from '@/components/Sidebar';
import WeekSummary from '@/components/market/WeekSummary';
import WeekBand from '@/components/market/WeekBand';
import { useWeek } from '@/useWeek';
import MarketHead from '@/components/market/MarketHead';
import SessionBand from '@/components/market/SessionBand';
import { DayNewsCard, IndexTrendsCard } from '@/components/market/DayNewsCard';
import Commodities from '@/components/market/Commodities';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { CustomBar, CustomBlocks, CustomButton, CustomProvider, useCustomPage } from '@/components/CustomBlocks';

const LABELS: Record<string, string> = { actu: 'L’actualité du jour', tendances: 'La tendance des indices', seance: 'La séance', semaine: 'Tes lignes depuis lundi', secteurs: 'Secteurs devant et derrière', matieres: 'Matières premières', video: 'Les titres de la vidéo du vendredi' };

/**
 * Tabs « Jour » and « Semaine » of « Marché »: the day (the session, the indices, the user's lines, the sectors ahead and behind) or, with `week`,
 * the week (since Monday, the sectors of the week, the titles of the Friday video).
 * The videos and the readings themselves are in « Ressources ».
 * Everything here is read from public sources, no AI.
 */
export default function Market({ state, week = false, set, go }: { state: AppState; week?: boolean; set?: (fn: (p: AppState) => AppState) => void; go?: (t: TabId) => void }) {
  return week ? <WeekPage state={state} set={set} go={go} /> : <MarketPage state={state} w={null} go={go} />;
}

/** The week is read once for the band and the lines card. */
function WeekPage({ state, set, go }: { state: AppState; set?: (fn: (p: AppState) => AppState) => void; go?: (t: TabId) => void }) {
  return <MarketPage state={state} w={useWeek(state)} set={set} go={go} />;
}

function MarketPage({ state, w, set, go }: { state: AppState; set?: (fn: (p: AppState) => AppState) => void; w: ReturnType<typeof useWeek> | null; go?: (t: TabId) => void }) {
  const week = w !== null;
  const hasLines = useMemo(() => computePositions(state).some((p) => p.qty > 0), [state]);
  const custom = useCustomPage(week ? 'noobtrack-marche-semaine-layout' : 'noobtrack-marche-layout');
  const [picked, setPicked] = useState<string | null>(null);
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(...FIRST);
  return (
    <CustomProvider value={custom}>
    <div className="mx-auto flex max-w-page flex-col gap-4">
      <MarketHead tab={week ? 'marketWeek' : 'market'} go={go} right={<CustomButton />} sub={week ? 'Ta rétrospective depuis lundi : tes placements, les indices, les matières premières, les secteurs et les titres de la vidéo du vendredi.' : `${today.charAt(0).toUpperCase() + today.slice(1)} · la séance, les indices et les secteurs devant ou derrière (relus toutes les 15 minutes).`} />
      {w ? <WeekBand week={w.week} failed={w.failed} hasLines={w.hasLines} />
        : <SessionBand state={state} picked={picked} onPick={(id) => setPicked((p) => (p === id ? null : id))} />}
      <div className="custom-grid">
      <CustomBlocks blocks={[
        ...(week ? [] : [{ id: 'actu', label: LABELS.actu, width: 'half' as const, tall: true, node: <DayNewsCard /> }]),
        { id: 'matieres', label: LABELS.matieres, width: 'half' as const, node: <Commodities week={week} /> },
        ...(week ? [] : [{ id: 'tendances', label: LABELS.tendances, width: 'half' as const, node: <IndexTrendsCard /> }]),
        ...(week ? [] : [{ id: 'seance', label: 'Tes lignes aujourd’hui', width: 'half' as const, node: hasLines ? <DailyRecap state={state} page bare pickedIndex={picked} /> : (
          <section className={`${DASH_FRAME} px-5 py-4 text-[13px] text-ink-muted sm:px-6`}>
            <h2 className="text-[15px] font-semibold text-ink">La séance</h2>
            <p className="mt-1">Ajoute tes actions et tes ETF dans Investissements : tu verras ici comment ils ont bougé dans la journée et pourquoi.</p>
          </section>
        ) }]),
        ...(w ? [{ id: 'semaine', label: LABELS.semaine, width: 'half' as const, node: <WeekSummary week={w.week} failed={w.failed} hasLines={w.hasLines} reading={w.reading} /> }] : []),
        { id: 'secteurs', label: LABELS.secteurs, width: 'full' as const, node: <MarketSectors week={week} go={go} /> },
        ...(week && set ? [{ id: 'video', label: LABELS.video, width: 'full' as const, node: <VideoWeek state={state} set={set} go={go} /> }] : []),
      ]} />
      </div>
      <CustomBar labels={LABELS} />
    </div>
    </CustomProvider>
  );
}
