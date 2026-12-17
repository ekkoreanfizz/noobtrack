import { useEffect, useMemo, useState } from 'react';
import { useLocalStorage } from '@/useLocalStorage';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import DailyRecap from '@/components/DailyRecap';
import SectorRotation from '@/components/SectorRotation';
import FridayVideo from '@/components/FridayVideo';
import Readings from '@/components/Readings';
import WeekSummary from '@/components/market/WeekSummary';
import { CustomBar, CustomBlocks, CustomButton, CustomProvider, useCustomPage } from '@/components/CustomBlocks';

const LABELS: Record<string, string> = { seance: 'La séance', semaine: 'La semaine', secteurs: 'Où va l’argent', video: 'La vidéo du vendredi', mardi: 'Le point de marché du mardi', lectures: 'Mes lectures' };

/**
 * « Actualité du marché »: the day's session and the user's lines, where the money goes (Europe and
 * United States), the Friday video and the authors followed. Everything here is read from public sources, no AI.
 */
export default function Market({ state }: { state: AppState }) {
  const hasLines = useMemo(() => computePositions(state).some((p) => p.qty > 0), [state]);
  const custom = useCustomPage('noobtrack-marche-layout');
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  // « Aujourd’hui » or « Cette semaine »: the session or the week, and where the money went over the same time.
  const [view, setView] = useLocalStorage<string>('noobtrack-marche-vue', 'jour');
  const week = view === 'semaine';
  const [secDays, setSecDays] = useState(week ? 7 : 1);
  useEffect(() => setSecDays(week ? 7 : 1), [week]);
  const tab = (on: boolean) => `rounded-lg px-4 py-2 text-[14px] ${on ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:bg-bg-hover hover:text-ink'}`;
  return (
    <CustomProvider value={custom}>
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[13px] text-ink-muted">{today.charAt(0).toUpperCase() + today.slice(1)}</div>
          <h1 className="font-display text-[28px] font-semibold text-ink">Actualité du marché</h1>
          <p className="text-[13px] text-ink-muted">Aujourd’hui : la séance et les secteurs du jour (relus toutes les 15 minutes). Cette semaine : le résumé des 5 dernières séances, les secteurs sur la semaine et les vidéos de la semaine. Tes lectures sont dans les deux.</p>
        </div>
        <CustomButton className="mt-1" />
      </div>
      <div className="flex gap-1 self-start rounded-xl border border-line bg-bg-card p-1" role="tablist" aria-label="Jour ou semaine">
        <button role="tab" aria-selected={!week} onClick={() => setView('jour')} className={tab(!week)} title="La séance du jour et les secteurs sur la journée">Aujourd’hui</button>
        <button role="tab" aria-selected={week} onClick={() => setView('semaine')} className={tab(week)} title="Le résumé des 5 dernières séances et les secteurs sur la semaine">Cette semaine</button>
      </div>
      <CustomBlocks blocks={[
        ...(week ? [] : [{ id: 'seance', label: LABELS.seance, node: hasLines ? <DailyRecap state={state} page /> : (
          <section className="rounded-xl border border-line bg-bg-card px-5 py-4 text-[13px] text-ink-muted sm:px-6">
            <h2 className="text-[15px] font-semibold text-ink">La séance</h2>
            <p className="mt-1">Ajoute tes actions et tes ETF dans Investissements : tu verras ici comment ils ont bougé dans la journée et pourquoi.</p>
          </section>
        ) }]),
        ...(week ? [{ id: 'semaine', label: LABELS.semaine, node: <WeekSummary state={state} /> }] : []),
        { id: 'secteurs', label: LABELS.secteurs, node: <SectorRotation state={state} both days={secDays} onDays={setSecDays} /> },
      ]} />
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
        <CustomBlocks blocks={[
          // The videos sum up the week (Friday) or the fortnight (Tuesday): in « Cette semaine »; the articles, every day.
          ...(week ? [{ id: 'video', label: LABELS.video, node: <FridayVideo state={state} /> }, { id: 'mardi', label: LABELS.mardi, node: <FridayVideo state={state} kind="mardi" /> }] : []),
          { id: 'lectures', label: LABELS.lectures, node: <Readings state={state} /> },
        ]} />
      </div>
      <CustomBar labels={LABELS} />
    </div>
    </CustomProvider>
  );
}
