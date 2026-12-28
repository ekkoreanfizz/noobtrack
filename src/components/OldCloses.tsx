import { dayFr } from '@/chartDates';
import type { ClosesInfo } from '@/lineCloses';

/** Under a curve drawn with the prices of a former day: which day, while the new ones are read or when they could not be. */
export default function OldCloses({ info, className, what = 'Cours' }: { info: ClosesInfo; className: string; what?: 'Cours' | 'Dividendes' }) {
  if (!info.old) return null;
  return <p role="status" className={className}>{what} lus le {dayFr(info.old)}{info.failed ? ' : Yahoo ne répond pas pour l’instant.' : ', mise à jour en cours…'}</p>;
}
