import { opensOn, type CurvePeriod } from '@/chartDates';

const PERIODS: { key: CurvePeriod; label: string; title: string }[] = [
  { key: '1w', label: '1 sem.', title: 'Les 7 derniers jours' },
  { key: '1m', label: '1 mois', title: 'Le dernier mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' },
  { key: '1y', label: '1 an', title: 'La dernière année' },
  { key: 'all', label: 'Tout', title: 'Depuis le début de la courbe' },
];

/**
 * Period buttons of a band's curve. A period longer than the history would draw the very same curve as « Tout »:
 * it is not shown until there are enough days.
 */
export default function PeriodButtons({ value, onChange, first, last }: { value: CurvePeriod; onChange: (p: CurvePeriod) => void; first: string; last: string }) {
  const closed = PERIODS.filter((p) => !!first && opensOn(p.key, first) > last);
  return (
    <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
      {PERIODS.filter((p) => !closed.includes(p)).map((p) => (
        <button key={p.key} type="button" title={p.title} aria-pressed={value === p.key} onClick={() => onChange(p.key)}
          className={`rounded-full px-3 py-1 text-xs font-medium ${value === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>
      ))}
    </div>
  );
}
