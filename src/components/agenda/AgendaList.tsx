import { useState } from 'react';
import { DASH_FRAME, DashTitle } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import { byWeek, filterAgenda, type AgendaEvent, type AgendaFilter } from '@/agenda';
import type { Followed } from '@/agendaCompanies';
import { plainDay, weekDay } from '@/components/agenda/days';

const FILTERS: [AgendaFilter, string][] = [['tout', 'Tout'], ['eco', 'Taux et économie'], ['resultats', 'Résultats'], ['miens', 'Tes titres']];
const DOT: Record<AgendaEvent['kind'], string> = { taux: 'bg-[#b4552d]', eco: 'bg-[#c99a3b]', resultats: 'bg-[#8a6446]' };
const KINDS: [AgendaEvent['kind'], string][] = [['taux', 'Décision sur les taux'], ['eco', 'Chiffre de l’économie'], ['resultats', 'Résultats d’entreprise']];
const FIRST = 5;

/** « À venir »: week by week, the first five weeks then the rest on demand. */
export default function AgendaList({ events, undated }: { events: AgendaEvent[]; undated: Followed[] | null }) {
  const [filter, setFilter] = useState<AgendaFilter>('tout');
  const [all, setAll] = useState(false);
  const weeks = byWeek(filterAgenda(events, filter));
  const missing = filter === 'miens' ? (undated ?? []).filter((c) => c.tie) : [];
  return (
    <section aria-label="À venir" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <DashTitle title="À venir" right={
        <div className="flex flex-wrap justify-end gap-1.5">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id}
              className={`rounded-full border-[1.5px] px-3 py-1 text-[12.5px] font-semibold ${filter === id ? 'border-transparent bg-[rgb(var(--band-1))] text-white' : 'border-line text-ink-muted hover:text-ink'}`}>{label}</button>
          ))}
        </div>} />
      {(all ? weeks : weeks.slice(0, FIRST)).map((w) => (
        <div key={w.monday} className="mt-3.5">
          <h3 className="text-[12.5px] font-semibold text-ink-muted">Semaine du {plainDay(w.monday)}</h3>
          {w.days.map((d) => (
            <div key={d.date} className="grid grid-cols-[92px_minmax(0,1fr)] gap-3 border-b border-line py-2.5 last:border-0">
              <div className="num text-[13.5px] font-semibold text-ink">{weekDay(d.date)}</div>
              <ul className="grid gap-1.5">
                {d.events.map((e) => (
                  <li key={`${e.kind}${e.ticker ?? e.name}`} className="flex flex-wrap items-baseline gap-x-2 text-[13.5px]">
                    <span aria-hidden className={`h-2.5 w-2.5 shrink-0 self-center rounded-full ${DOT[e.kind]}`} />
                    <b className="font-semibold text-ink">{e.kind === 'resultats' ? `Résultats ${e.name}` : e.name}</b>
                    <span className="text-ink-muted">{[e.sector && SECTORS[e.sector].short, e.when].filter(Boolean).join(' · ')}</span>
                    {e.tie && <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${e.tie === 'mine' ? 'bg-[#2f8a57]/15 text-gain' : 'bg-bg-hover text-ink-muted'}`}>{e.tie === 'mine' ? 'Dans tes titres' : 'Dans ta watchlist'}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
      {!weeks.length && <p className="mt-3 text-[13px] text-ink-muted">{filter === 'miens' ? 'Aucune date connue pour tes actions et ta watchlist dans les 4 prochains mois. Les ETF n’ont pas de résultats.' : 'Aucune date connue pour le moment.'}</p>}
      {missing.length > 0 && <p className="mt-3 text-[12.5px] text-ink-muted">Pas de date trouvée : {missing.map((c) => c.name).join(', ')}.</p>}
      {weeks.length > FIRST && <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 text-[13px] font-semibold text-ink-muted underline hover:text-ink">{all ? 'Voir moins' : 'Voir les semaines suivantes'}</button>}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        {KINDS.map(([k, label]) => <span key={k} className="flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} />{label}</span>)}
      </div>
    </section>
  );
}
