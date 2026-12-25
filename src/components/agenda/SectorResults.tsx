import Unfold from '@/components/Unfold';
import { useState } from 'react';
import { DASH_FRAME, DashTitle } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import { bySector, type AgendaEvent } from '@/agenda';
import type { Followed } from '@/agendaCompanies';
import { shortDay } from '@/components/agenda/days';

const SHOWN = 3;

/** « Résultats par secteur »: the first three companies to publish, then the others on demand. */
export default function SectorResults({ events, undated, failed }: { events: AgendaEvent[]; undated: Followed[] | null; failed: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const row = (e: ReturnType<typeof bySector>[number]['list'][number]) => (
  <div key={e.ticker} className="mt-0.5 flex items-baseline justify-between gap-2 text-[13px]">
    <span className={`min-w-0 truncate ${e.tie === 'mine' ? 'font-semibold text-gain' : 'text-ink'}`} title={e.tie === 'mine' ? `${e.name} : dans tes titres` : e.name}>{e.name}</span>
    <span className="num shrink-0 text-ink-muted">{shortDay(e.date)}</span>
  </div>
  );
  return (
    <section aria-label="Résultats par secteur" className={`${DASH_FRAME} px-5 py-4`}>
      <DashTitle title="Résultats par secteur" />
      {!undated ? <p className="mt-3 text-[13px] text-ink-muted">{failed ? 'Les dates de résultats n’ont pas pu être lues (connexion ou Yahoo Finance indisponible). Réessaie plus tard.' : 'Lecture des dates de résultats…'}</p>
        : bySector(events, undated).map((s) => (
          <div key={s.sector} className="border-b border-line py-2.5 last:border-0">
            <h3 className="text-[13px] font-semibold text-ink">{SECTORS[s.sector].short}</h3>
            {s.list.slice(0, SHOWN).map(row)}
            <Unfold open={open === s.sector}>{s.list.slice(SHOWN).map(row)}</Unfold>
            {s.list.length > SHOWN && (
              <button type="button" aria-expanded={open === s.sector} onClick={() => setOpen(open === s.sector ? null : s.sector)} className="mt-0.5 text-[12.5px] font-semibold text-ink-muted underline hover:text-ink">
                {open === s.sector ? 'Voir moins' : `Voir ${s.list.length - SHOWN} de plus`}
              </button>
            )}
            {s.undated.length > 0 && <p className="mt-0.5 text-[12px] text-ink-muted">Pas de date trouvée : {s.undated.join(', ')}</p>}
          </div>
        ))}
    </section>
  );
}
