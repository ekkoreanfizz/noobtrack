import { useMemo } from 'react';
import type { Candle } from '@/priceStats';
import { dayMonth } from '@/chartDates';
import { SECTOR_PERIODS, sectorCurve, type PeriodDef } from '@/sectorMoves';
import { useWidth } from '@/useWidth';
import { signed } from '@/components/sectors/RotationMap';

const X0 = 46, H = 194, Y0 = 10, Y1 = 170;
/** Room kept on the right for the two names. */
const NAMES = 130;
const WEEK = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const month = (iso: string) => dayMonth(iso).split('\u00a0')[1];

/** Graduations under the curve: the days over a week, the Mondays over a month, then the months (every other one over a year). */
export function timeTicks(dates: string[], days: number): { date: string; label: string }[] {
  if (!dates.length) return [];
  if (days <= 7) return dates.map((d) => ({ date: d, label: WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()] }));
  const out: { date: string; label: string }[] = [];
  for (let t = Date.parse(dates[0]); t <= Date.parse(dates[dates.length - 1]); t += 86400000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (days <= 31) { if (new Date(t).getUTCDay() === 1) out.push({ date: iso, label: dayMonth(iso) }); }
    else if (iso.endsWith('-01') && (days < 365 || Number(iso.slice(5, 7)) % 2 === 1)) out.push({ date: iso, label: month(iso) });
  }
  return out;
}

/** The sector and the whole market since the start of the period, with % on the left and time below. */
export default function SectorCurve({ pts, market, period, name }: { pts: Candle[]; market: Candle[]; period: PeriodDef; name: string }) {
  const curve = useMemo(() => sectorCurve(pts, market, period.days), [pts, market, period.days]);
  const [box, W] = useWidth(780), X1 = W - NAMES;
  if (curve.length < 2) return <p className="py-6 text-[13px] text-ink-muted">Pas assez de cours pour cette période.</p>;
  const all = [0, ...curve.flatMap((c) => [c.sector, c.market])];
  const min = Math.min(...all), max = Math.max(...all);
  const step = [1, 2, 5, 10, 20, 25, 50].find((s) => (max - min) / s <= 4.5) ?? 100;
  const lo = Math.floor(min / step) * step, hi = Math.max(lo + step, Math.ceil(max / step) * step);
  const t0 = Date.parse(curve[0].date), t1 = Date.parse(curve[curve.length - 1].date);
  const X = (d: string) => X0 + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (X1 - X0), Y = (v: number) => Y0 + ((hi - v) / (hi - lo)) * (Y1 - Y0);
  const path = (k: 'sector' | 'market') => curve.map((c) => `${X(c.date).toFixed(1)},${Y(c[k]).toFixed(1)}`).join(' ');
  const levels = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const end = curve[curve.length - 1];
  // The two names at the end of the lines never overlap.
  let ys = Y(end.sector), ym = Y(end.market);
  if (Math.abs(ys - ym) < 17) { const mid = (ys + ym) / 2, side = ys <= ym ? -1 : 1; ys = mid + side * 8.5; ym = mid - side * 8.5; }
  const axis = 'fill-ink-muted text-[11.5px]';
  return (
    <div ref={box}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="num block" role="img" aria-label={`${name}\u00a0: ${signed(end.sector)}\u00a0% ${period.now}, marché ${signed(end.market)}\u00a0%`}>
      {levels.map((v) => (
        <g key={v}>
          <line x1={X0} x2={X1} y1={Y(v)} y2={Y(v)} className={v === 0 ? 'stroke-line-strong' : 'stroke-line-soft'} />
          <text x={X0 - 5} y={Y(v) + 4} textAnchor="end" className={axis}>{v === 0 ? '0' : signed(v, 0)}{'\u00a0'}%</text>
        </g>
      ))}
      {timeTicks(curve.map((c) => c.date), period.days).map((t) => (
        <g key={t.date}>
          <line x1={X(t.date)} x2={X(t.date)} y1={Y1} y2={Y1 + 5} className="stroke-line-strong" />
          <text x={X(t.date)} y={Y1 + 18} textAnchor="middle" className={axis}>{t.label}</text>
        </g>
      ))}
      <polyline points={path('market')} fill="none" strokeWidth="2" className="stroke-second" opacity=".75" />
      <polyline points={path('sector')} fill="none" strokeWidth="2.6" className="stroke-brand" />
      <text x={X1 + 8} y={ys + 4} className="fill-ink text-[12.5px] font-medium">{name.length > 9 ? 'Secteur' : name} {signed(end.sector)}{'\u00a0'}%</text>
      <text x={X1 + 8} y={ym + 4} className={axis}>Marché {signed(end.market)}{'\u00a0'}%</text>
    </svg>
    </div>
  );
}

/** The curve of the page's period; a single session has none, so the week is drawn and said so. */
export function CurveOf(p: { pts: Candle[]; market: Candle[]; period: PeriodDef; name: string }) {
  if (p.period.id !== '1J') return <SectorCurve {...p} />;
  return <div><p className="mb-1 text-[12px] text-ink-muted">Sa courbe depuis lundi</p><SectorCurve {...p} period={SECTOR_PERIODS[0]} /></div>;
}
