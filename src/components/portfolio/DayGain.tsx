import { eur, fr } from '@/format';

const TIP = 'Variation de la séance du jour (depuis la clôture de la veille) sur tes lignes dont le cours est suivi. Les lignes au prix saisi à la main ne comptent pas.';

/** « Aujourd’hui : +X € (+Y %) », or nothing while the day’s moves aren’t known. */
export default function DayGain({ g, label = 'Aujourd’hui', className = '' }: { g: { eur: number; pct: number } | null; label?: string; className?: string }) {
  if (!g) return null;
  const up = g.eur >= 0;
  return (
    <span className={`num ${className}`} title={TIP}>
      <span className="text-ink-muted">{label}{label ? '\u00a0: ' : ''}</span>
      <span className={`font-semibold ${up ? 'text-gain' : 'text-accent-red'}`}>{up ? '+' : '−'}{eur(Math.abs(g.eur), 0)}</span>{' '}
      <span className={up ? 'text-gain' : 'text-accent-red'}>({up ? '+' : '−'}{fr(Math.abs(g.pct), 2)}{'\u00a0'}%)</span>
    </span>
  );
}
