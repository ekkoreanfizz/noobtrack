import Unfold from '@/components/Unfold';
import Retry from '@/components/Retry';
import { useState } from 'react';
import { DASH_FRAME, DashTitle } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import { bySector, type AgendaEvent } from '@/agenda';
import { shortDay } from '@/components/agenda/days';

const SHOWN = 3;

/** « Résultats par secteur »: the first three companies to publish, then the others on demand. */
export default function SectorResults({ events, read, failed }: { events: AgendaEvent[]; read: boolean; failed: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const sectors = bySector(events);
  const row = (e: ReturnType<typeof bySector>[number]['list'][number]) => (
  <div key={e.ticker} className="mt-0.5 flex items-baseline justify-between gap-2 text-[13px]">
    <span className={`min-w-0 truncate ${e.tie === 'mine' ? 'font-medium text-gain' : 'text-ink'}`} title={e.tie === 'mine' ? `${e.name} : dans tes titres` : e.name}>{e.name}</span>
    <span className="num shrink-0 text-ink-muted">{shortDay(e.date)}</span>
  </div>
  );
  return (
    <section aria-label="Résultats par secteur" className={`${DASH_FRAME} px-6 py-4`}>
      <DashTitle title="Résultats par secteur" />
      {!read ? <p className="mt-3 text-[13px] text-ink-muted">{failed ? <>Les dates de résultats n’ont pas pu être lues (connexion ou Yahoo Finance indisponible). <Retry /></> : 'Lecture des dates de résultats…'}</p>
        : !sectors.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucune date connue pour le moment.</p>
        : <div className="gap-8 min-[1800px]:mt-2 min-[1800px]:columns-2">{sectors.map((s) => (
          <div key={s.sector} className="break-inside-avoid border-b border-line py-2 last:border-0">
            <h3 className="text-[13px] font-semibold text-ink">{SECTORS[s.sector].short}</h3>
            {s.list.slice(0, SHOWN).map(row)}
            <Unfold open={open === s.sector}>{s.list.slice(SHOWN).map(row)}</Unfold>
            {s.list.length > SHOWN && (
              <button type="button" aria-expanded={open === s.sector} onClick={() => setOpen(open === s.sector ? null : s.sector)} className="mt-0.5 text-[12.5px] font-medium text-ink-muted underline hover:text-ink">
                {open === s.sector ? 'Voir moins' : `Voir ${s.list.length - SHOWN} de plus`}
              </button>
            )}
          </div>
        ))}</div>}
    </section>
  );
}
