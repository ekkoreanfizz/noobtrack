import { FIRST } from '@/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Candle } from '@/priceStats';
import type { Trend } from '@/valuation';
import { money } from '@/valuationWords';
import { currentUiZoom } from '@/uiZoom';
import { Seg } from '@/components/analysis/chart/Seg';

const H = 350, L = 52, R = 62, T = 8, B = 26, YEAR = 365.25 * 864e5;
type Span = '5' | '10' | 'all';
const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`), long = (iso: string) => new Date(time(iso)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(...FIRST);

/** The closes of every day and the line that runs through them (logarithmic scale). No zones here: they have their own chart. */
export default function TrendChart({ daily, trend, ccy, name }: { daily: Candle[]; trend: Trend | null; ccy: string; name: string }) {
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(0), [span, setSpan] = useState<Span>('all'), [hover, setHover] = useState<Candle | null>(null);
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => setW(el.clientWidth)); o.observe(el); setW(el.clientWidth); return () => o.disconnect(); }, []);
  const start = trend?.from ?? daily.find((c) => c.date >= '2003-01-01')?.date ?? daily[0].date, end = daily.at(-1)!, first = start.slice(0, 4), age = (time(end.date) - time(start)) / YEAR;
  const g = useMemo(() => {
    if (!W) return null;
    const from = span === 'all' ? start : new Date(Math.max(time(start), time(end.date) - Number(span) * YEAR)).toISOString().slice(0, 10);
    const pts = daily.filter((c) => c.date >= from && c.close > 0), a = time(pts[0].date), b = time(end.date), at = (d: string, k: number) => (trend ? trend.at(d) * Math.exp(k * trend.sd) : NaN);
    const closes = pts.map((c) => c.close), low = Math.min(...closes, ...(trend ? [at(pts[0].date, -1)] : [])) * 0.97, high = Math.max(...closes, ...(trend ? [at(end.date, 1)] : [])) * 1.03;
    const X = (d: string) => L + ((time(d) - a) / (b - a || 1)) * (W - L - R), Y = (v: number) => H - B - ((Math.log(v) - Math.log(low)) / (Math.log(high) - Math.log(low))) * (H - B - T);
    const ticks: number[] = [], wide = Math.log(high / low);
    // Round prices, as many as the height holds without crowding.
    for (let d = -3; d < 7; d++) for (const m of wide < 0.7 ? [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.2, 2.4, 2.6, 2.8, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9] : [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 7.5]) { const v = m * 10 ** d; if (v > low && v < high && (!ticks.length || Y(ticks[ticks.length - 1]) - Y(v) >= 20)) ticks.push(v); }
    const y0 = Number(pts[0].date.slice(0, 4)) + 1, y1 = Number(end.date.slice(0, 4)), step = [1, 2, 5, 10].find((q) => ((W - L - R) / Math.max(1, y1 - y0 + 1)) * q >= 42) ?? 10;
    const years = Array.from({ length: Math.max(0, y1 - y0 + 1) }, (_, i) => y0 + i).filter((y) => y % step === 0);
    return { pts, a, b, at, X, Y, ticks, years, path: pts.map((c) => `${X(c.date).toFixed(1)},${Y(c.close).toFixed(1)}`).join(' ') };
  }, [daily, trend, span, W, start, end]);
  const move = (x: number) => { if (!g || !box.current) return; const r = box.current.getBoundingClientRect(), px = (x - r.left) / currentUiZoom(), t = g.a + ((px - L) / (W - L - R)) * (g.b - g.a); let lo = 0, hi = g.pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (time(g.pts[m].date) < t) lo = m + 1; else hi = m; } setHover(g.pts[lo]); };
  const now = trend?.at(end.date), yP = g ? g.Y(end.close) : 0, yT = g && now ? g.Y(now) : 0, mid = (yP + yT) / 2, gap = Math.max(9, Math.abs(yP - yT) / 2), up = now && end.close < now ? 1 : -1;
  return (
    <div className="num min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-[16px] font-semibold text-ink">Le cours et sa tendance</h4>
        <Seg label="Période du graphique" value={span} onPick={setSpan} items={[{ id: '5', label: '5 ans' }, { id: '10', label: '10 ans' }, { id: 'all', label: `Depuis ${first}` }]} disabled={(s) => s !== 'all' && age < Number(s)} /></div>
      <p className="mt-0.5 min-h-[20px] text-[13px] text-ink-muted">{hover ? <>{long(hover.date)} : cours <b className="text-ink">{money(hover.close, ccy, 2)}</b>{trend && <>, tendance {money(trend.at(hover.date), ccy)}</>}</> : trend ? `Droite calculée depuis ${first}. Passe la souris sur la courbe pour lire un prix.` : 'Trop peu de cours pour tracer une tendance.'}</p>
      <div ref={box} className="mt-1.5 cursor-crosshair" onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)}>
        <svg width={W} height={H} role="img" aria-label={`Cours de ${name} et droite de tendance depuis ${first}`} className="block text-[12px]">
          {g && <>
            {g.ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={g.Y(v)} y2={g.Y(v)} className="stroke-line" strokeOpacity={0.7} /><text x={L - 8} y={g.Y(v) + 4} textAnchor="end" className="fill-ink-muted">{v.toLocaleString('fr-FR', { maximumFractionDigits: v < 0.1 ? 3 : v < 10 ? 2 : v < 100 ? 1 : 0 })}</text></g>)}
            {g.years.map((y) => { const x = g.X(`${y}-01-01`); return <g key={y}><line x1={x} x2={x} y1={T} y2={H - B} className="stroke-line" strokeOpacity={0.45} /><line x1={x} x2={x} y1={H - B} y2={H - B + 5} className="stroke-line-strong" /><text x={x} y={H - 6} textAnchor="middle" className="fill-ink-muted">{y}</text></g>; })}
            <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="stroke-line-strong" />
            {trend && <><polygon points={[[g.pts[0].date, 1], [end.date, 1], [end.date, -1], [g.pts[0].date, -1]].map(([d, k]) => `${g.X(d as string)},${g.Y(g.at(d as string, k as number))}`).join(' ')} className="fill-brand" fillOpacity={0.12} />
              <line x1={g.X(g.pts[0].date)} y1={g.Y(trend.at(g.pts[0].date))} x2={g.X(end.date)} y2={g.Y(trend.at(end.date))} className="stroke-brand" strokeWidth={2} /></>}
            <polyline points={g.path} fill="none" className="stroke-accent-blue" strokeWidth={span === '5' ? 1.8 : 1.5} strokeLinejoin="round" />
            <text x={W - R + 7} y={(now ? mid + up * gap : yP) + 4} className="fill-accent-blue text-[14px] font-semibold">{money(end.close, ccy)}</text>
            {now && <text x={W - R + 7} y={mid - up * gap + 4} className="fill-brand text-[14px] font-semibold">{money(now, ccy)}</text>}
            {hover && <><line x1={g.X(hover.date)} x2={g.X(hover.date)} y1={T} y2={H - B} className="stroke-ink" strokeDasharray="3 3" /><circle cx={g.X(hover.date)} cy={g.Y(hover.close)} r={4.5} className="fill-accent-blue stroke-bg-card" strokeWidth={2} /></>}
          </>}
        </svg>
      </div>
    </div>
  );
}
