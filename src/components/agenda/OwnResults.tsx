import { useState } from 'react';
import { DASH_FRAME, DashTitle } from '@/components/dashboard/DashCard';
import { inDays, type AgendaEvent } from '@/agenda';
import type { Followed } from '@/agendaCompanies';
import { shortDay } from '@/components/agenda/days';

const SHOWN = 8;

/** « Résultats de tes titres »: the next results of the user's shares and watchlist, those without a date last. */
export default function OwnResults({ events, undated, today }: { events: AgendaEvent[]; undated: Followed[] | null; today: string }) {
  const [all, setAll] = useState(false);
  const list: { id: string; name: string; tie: Followed['tie']; date: string | null }[] = [
    ...events.filter((e) => e.tie && e.kind === 'resultats').map((e) => ({ id: e.ticker!, name: e.name, tie: e.tie!, date: e.date })),
    ...(undated ?? []).filter((c) => c.tie).map((c) => ({ id: c.ticker, name: c.name, tie: c.tie, date: null })),
  ];
  if (!list.length) return null;
  return (
    <section aria-label="Résultats de tes titres" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <DashTitle title="Résultats de tes titres" />
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {(all ? list : list.slice(0, SHOWN)).map((c) => (
          <div key={c.id} className="min-w-0 rounded-xl border border-line px-3.5 py-2.5">
            <div className={`truncate text-[13px] font-semibold ${c.tie === 'mine' ? 'text-gain' : 'text-ink'}`} title={c.name}>{c.name}</div>
            {c.date && <div className="num text-[20px] font-semibold leading-tight text-ink">{shortDay(c.date)}</div>}
            <div className="text-[12px] text-ink-muted">{c.date ? inDays(c.date, today) : 'Date pas encore trouvée'}{c.tie === 'watch' && ' · watchlist'}</div>
          </div>
        ))}
      </div>
      {list.length > SHOWN && <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="mt-3 text-[13px] font-semibold text-ink-muted underline hover:text-ink">{all ? 'Voir moins' : `Voir ${list.length - SHOWN} de plus`}</button>}
    </section>
  );
}
