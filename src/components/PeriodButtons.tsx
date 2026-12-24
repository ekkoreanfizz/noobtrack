import { opensOn, type CurvePeriod } from '@/chartDates';

const PERIODS: { key: CurvePeriod; label: string; title: string }[] = [
  { key: '1w', label: '1 sem.', title: 'Les 7 derniers jours' },
  { key: '1m', label: '1 mois', title: 'Le dernier mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' },
  { key: '1y', label: '1 an', title: 'La dernière année' },
  { key: 'all', label: 'Tout', title: 'Depuis le début de la courbe' },
];
const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Period buttons of a band's curve. A period longer than the history would draw the very same curve as « Tout »:
 * it is not shown yet, and a line under the buttons says when the next one opens.
 */
export default function PeriodButtons({ value, onChange, first, last }: { value: CurvePeriod; onChange: (p: CurvePeriod) => void; first: string; last: string }) {
  const closed = PERIODS.filter((p) => !!first && opensOn(p.key, first) > last);
  const next = closed[0];
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
        {PERIODS.filter((p) => !closed.includes(p)).map((p) => (
          <button key={p.key} type="button" title={p.title} aria-pressed={value === p.key} onClick={() => onChange(p.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${value === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>
        ))}
      </div>
      {next && <span className="num text-[11.5px] text-[#e9dccd]" title="Il faut assez de jours enregistrés pour remplir la durée.">« {next.label} » à partir du {longDate(opensOn(next.key, first))}</span>}
    </div>
  );
}
