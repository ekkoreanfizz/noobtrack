import { useMemo } from 'react';
import type { Candle } from '@/priceStats';
import { dayFr } from '@/chartDates';
import { trends } from '@/chartTrends';
import { pctS } from '@/components/analysis/fmt';

const and = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}` : a[0]);
/** « Au-dessus de ses moyennes de 20 et 50 jours, sous celle de 200 jours. » */
export function placeOf(pts: Candle[]): string | null {
  const known = trends(pts).filter((t) => t.gapPct !== null), side = (up: boolean) => known.filter((t) => t.gapPct! >= 0 === up).map((t) => String(t.days));
  const over = side(true), under = side(false);
  if (!known.length) return null;
  const mean = (l: string[]) => `${l.length > 1 ? 'ses moyennes' : 'sa moyenne'} de ${and(l)} jours`;
  if (!under.length) return `Au-dessus de ${mean(over)}.`;
  if (!over.length) return `Sous ${mean(under)}.`;
  return `Au-dessus de ${mean(over)}, sous ${under.length > 1 ? 'celles' : 'celle'} de ${and(under)} jours.`;
}

/** Where the price stands today, and its last big move with what followed (an old move is never read as today's news). */
export default function PriceNow({ pts, move }: { pts: Candle[]; move: { index: number; pct: number } | null }) {
  const place = useMemo(() => placeOf(pts), [pts]), last = pts[pts.length - 1], then = move && pts[move.index];
  const weeks = then ? Math.round((Date.parse(last.date) - Date.parse(then.date)) / (7 * 864e5)) : 0, since = then ? (last.close / then.close - 1) * 100 : 0;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <h3 className="text-[15px] font-semibold text-ink">Où en est le cours</h3>
      {place && <p className="mt-1 text-[13.5px] text-ink">{place}</p>}
      <p className="num mt-1.5 text-[13px] text-ink-muted" title="Gros mouvement : au moins 3 % en une séance et deux fois le mouvement habituel du titre, sur les 6 derniers mois">
        {then ? <><b className="font-semibold text-ink">Dernier gros mouvement : {pctS(move.pct)} le {dayFr(then.date)}</b>{weeks > 0 && `, il y a ${weeks} semaine${weeks > 1 ? 's' : ''}`}. Depuis, le cours a fait {pctS(since)}.</> : 'Pas de gros mouvement ces 6 derniers mois.'}</p>
    </div>
  );
}
