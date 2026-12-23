import { opensOn, type CurvePeriod } from '@/chartDates';

const PERIODS: { key: CurvePeriod; label: string; title: string }[] = [
  { key: '1m', label: '1 mois', title: 'Le dernier mois' },
  { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' },
  { key: '1y', label: '1 an', title: 'La dernière année' },
  { key: 'all', label: 'Tout', title: 'Depuis le début de la courbe' },
];
const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Period buttons of a band's curve. A period longer than the history would draw the very same curve as « Tout »:
 * it is greyed out, and its bubble gives the day it opens.
 */
export default function PeriodButtons({ value, onChange, first, last }: { value: CurvePeriod; onChange: (p: CurvePeriod) => void; first: string; last: string }) {
  return (
    <div className="flex gap-0.5 rounded-full bg-white/10 p-[3px]" role="group" aria-label="Période">
      {PERIODS.map((p) => {
        const opens = first ? opensOn(p.key, first) : '';
        const closed = !!first && opens > last;
        return (
          <span key={p.key} title={closed ? `Pas encore assez de jours enregistrés : disponible à partir du ${longDate(opens)}` : p.title}>
            <button type="button" disabled={closed} aria-pressed={value === p.key} onClick={() => onChange(p.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${closed ? 'cursor-not-allowed text-white/35' : value === p.key ? 'bg-white text-[rgb(var(--band-1))]' : 'text-[#f1e6da] hover:bg-white/10'}`}>{p.label}</button>
          </span>
        );
      })}
    </div>
  );
}
