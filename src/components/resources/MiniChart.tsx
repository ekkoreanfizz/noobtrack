import type { Candle } from '@/priceStats';
import { paletteOf } from '@/titleChart/palette';
import { useTheme } from '@/theme';

const W = 320, H = 116, MONTHS = 72;

/** Six years of monthly candles with the zones that fall in view: blue under the price, red over it. */
export default function MiniChart({ points, zones }: { points: Candle[]; zones: [number, number][] }) {
  const c = paletteOf(useTheme().theme === 'dark'), pts = points.slice(-MONTHS);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1].close, low = Math.min(...pts.map((p) => p.low)), high = Math.max(...pts.map((p) => p.high));
  const near = zones.filter(([lo]) => lo <= last).sort((a, b) => b[1] - a[1])[0];
  const bottom = Math.min(low, near?.[0] ?? low), k = H / ((high - bottom) * 1.06 || 1), y = (v: number) => H - (v - bottom) * k - 3, step = W / pts.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
      {zones.filter(([lo, hi]) => hi > bottom && lo < high).map(([lo, hi]) => { const up = lo > last; return <rect key={lo} x={0} width={W} y={y(hi)} height={Math.max(2, y(lo) - y(hi))} fill={`rgba(${up ? c.fill.r : c.fill.s},.28)`} stroke={up ? c.r : c.s} strokeWidth={0.6} />; })}
      {pts.map((p, i) => { const o = p.open ?? pts[i - 1]?.close ?? p.close, x = (i + 0.5) * step, col = p.close >= o ? c.up : c.down;
        return <g key={p.date} stroke={col} fill={col}><line x1={x} x2={x} y1={y(p.high)} y2={y(p.low)} strokeWidth={0.8} /><rect x={x - step * 0.32} width={step * 0.64} y={y(Math.max(o, p.close))} height={Math.max(0.8, y(Math.min(o, p.close)) - y(Math.max(o, p.close)))} stroke="none" /></g>; })}
    </svg>
  );
}
