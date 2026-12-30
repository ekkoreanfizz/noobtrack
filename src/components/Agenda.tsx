import { FIRST } from '@/format';
import type { AppState } from '@/types';
import { useAgenda } from '@/useAgenda';
import type { TabId } from '@/components/Sidebar';
import MarketHead from '@/components/market/MarketHead';
import AgendaBand from '@/components/agenda/AgendaBand';
import AgendaList from '@/components/agenda/AgendaList';
import OwnResults from '@/components/agenda/OwnResults';
import SectorResults from '@/components/agenda/SectorResults';

/** Tab « Agenda » of « Marché »: the big dates to come. Rates and economy from the official calendars, results from Yahoo Finance. */
export default function Agenda({ state, go }: { state: AppState; go?: (t: TabId) => void }) {
  const { events, undated, today, failed, readAt } = useAgenda(state);
  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <MarketHead tab="agenda" go={go} sub="Les grosses dates à venir : décisions sur les taux, chiffres de l’économie et résultats des grandes entreprises de chaque secteur." />
      <AgendaBand events={events} today={today} />
      <OwnResults events={events} undated={undated} today={today} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] min-[1800px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <AgendaList events={events} />
        <SectorResults events={events} read={!!undated} failed={failed} />
      </div>
      <p className="text-[12px] text-ink-muted">
        Heures de Paris. Taux et économie : calendriers officiels de la Fed, de la BCE et du ministère américain du Travail. Résultats : Yahoo Finance
        {readAt ? `, lus le ${new Date(readAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(...FIRST)}` : ''}, et sites des entreprises. Une entreprise peut changer sa date.
      </p>
    </div>
  );
}
