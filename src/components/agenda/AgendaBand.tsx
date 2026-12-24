import { BAND_CLASS } from '@/components/market/SessionBand';
import { inDays, type AgendaEvent } from '@/agenda';
import { longDay, shortDay } from '@/components/agenda/days';

/** Band of « Agenda »: the next big day, then the next rates, inflation and results of the user's shares. */
export default function AgendaBand({ events, today }: { events: AgendaEvent[]; today: string }) {
  const next = events[0];
  if (!next) return null;
  const same = events.filter((e) => e.date === next.date);
  const own = events.find((e) => e.tie === 'mine') ?? events.find((e) => e.tie === 'watch');
  const tiles = [
    ...['Taux de la Fed', 'Taux de la BCE', 'Inflation américaine'].map((name) => ({ label: name, e: events.find((e) => e.name === name), under: null })),
    { label: own?.tie === 'watch' ? 'Dans ta watchlist' : 'Prochain chez toi', e: own, under: own?.name ?? null },
  ];
  return (
    <section aria-label="Prochaine grosse date" className={BAND_CLASS}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="text-[13px] text-[#e9dccd]">Prochaine grosse date · {inDays(next.date, today)}</div>
          <div className="font-display text-[34px] font-semibold leading-tight">{longDay(next.date)}</div>
          <div className="mt-0.5 text-[15px] font-semibold">
            {next.kind === 'resultats' ? `Résultats ${next.name}` : next.name}
            {next.when && <span className="font-normal text-[#e9dccd]"> ({next.when})</span>}
            {same.length > 1 && <span className="font-normal text-[#e9dccd]"> et {same.length - 1} autre{same.length > 2 ? 's' : ''}</span>}
          </div>
        </div>
        <div className="num grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {tiles.map(({ label, e, under }) => e && (
            <div key={label} className="min-w-[136px] max-w-[170px] rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2.5">
              <div className="text-[12px] text-[#e0cfbd]">{label}</div>
              <div className="text-[20px] font-semibold leading-tight">{shortDay(e.date)}</div>
              <div className="truncate text-[12px] text-[#e0cfbd]" title={under ?? undefined}>{under ?? inDays(e.date, today)}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
