import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import DailyRecap from '@/components/DailyRecap';
import SectorRotation from '@/components/SectorRotation';
import FridayVideo from '@/components/FridayVideo';
import Readings from '@/components/Readings';
import WeekSummary from '@/components/market/WeekSummary';

/**
 * « Actualité du marché »: the day's session and the user's lines, where the money goes (Europe and
 * United States), the Friday video and the authors followed. Everything here is read from public sources, no AI.
 */
export default function Market({ state }: { state: AppState }) {
  const hasLines = useMemo(() => computePositions(state).some((p) => p.qty > 0), [state]);
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div>
        <div className="text-[13px] text-ink-muted">{today.charAt(0).toUpperCase() + today.slice(1)}</div>
        <h1 className="font-display text-[28px] font-semibold text-ink">Actualité du marché</h1>
        <p className="text-[13px] text-ink-muted">Ce qui bouge aujourd’hui et sur la semaine, où va l’argent, et ce que disent les auteurs que tu suis. La séance et « Aujourd’hui » se relisent toutes les 15 minutes tant que la page est ouverte.</p>
      </div>
      {hasLines ? <DailyRecap state={state} page /> : (
        <section className="rounded-xl border border-line bg-bg-card px-5 py-4 text-[13px] text-ink-muted sm:px-6">
          <h2 className="text-[15px] font-semibold text-ink">La séance</h2>
          <p className="mt-1">Ajoute tes actions et tes ETF dans Investissements : tu verras ici comment ils ont bougé dans la journée et pourquoi.</p>
        </section>
      )}
      <WeekSummary state={state} />
      <SectorRotation state={state} both />
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
        <FridayVideo state={state} />
        <Readings state={state} />
      </div>
    </div>
  );
}
