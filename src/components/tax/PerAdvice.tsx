import { eur0 } from '@/format';
import type { PerAdvice as Advice } from '@/perAdvice';
import Help from '@/components/tax/Help';

/** The amount to pay each month on a PER, and why it stops there. */
export default function PerAdvice({ advice: a, year }: { advice: Advice; year: number }) {
  const box = 'rounded-lg border border-line bg-bg-card p-3';
  if (a.kind === 'low') return (
    <div className={box}>
      <p className="text-[13.5px] font-medium text-ink">Pas de montant conseillé</p>
      <p className="num mt-1 text-xs text-ink-muted">Ton revenu n’atteint pas la tranche à 30{'\u00a0'}%. {eur0(a.tryPay)} versés feraient environ {eur0(a.trySave)} d’impôt en moins, pour un argent bloqué jusqu’à la retraite.</p>
    </div>
  );
  if (a.kind === 'done') return (
    <div className={box}>
      <p className="num text-[13.5px] font-medium text-ink">Montant conseillé atteint : {eur0(a.total)} en {year}</p>
      <p className="mt-1 text-xs text-ink-muted">Verser plus cette année rapporterait peu ou rien.</p>
    </div>
  );
  return (
    <div className={box}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13.5px] text-ink">Montant conseillé<Help text="Calculé sur ton impôt seulement, pas sur ce que tu peux mettre de côté. L’argent est bloqué jusqu’à la retraite, sauf exceptions, et en principe imposé à la sortie. La baisse d’impôt se voit l’année suivante, après ta déclaration." /></span>
        <span className="num whitespace-nowrap text-[17px] font-semibold text-ink">{eur0(a.perMonth)} par mois</span>
      </div>
      <p className="num mt-1 text-xs text-ink-muted">
        {a.months > 1 ? `Pendant ${a.months} mois, ce mois-ci compris` : 'Avant le 31 décembre'} : {eur0(a.left)}{a.left < a.total ? ' de plus' : ''} en {year}, environ {eur0(a.save)} d’impôt en moins.{' '}
        {a.limit === 'cap' ? 'C’est ton plafond : au-delà, plus rien à déduire cette année.' : `Au-delà, 100\u00a0€ versés ne font plus gagner que ${a.nextRate}\u00a0€ environ, au lieu de 30\u00a0€.`}
      </p>
    </div>
  );
}
