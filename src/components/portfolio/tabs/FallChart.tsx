import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Fall } from '@/portfolioRisk';
import { chartTip } from '@/components/ChartTip';
import { FIRST, fr, niceTicks } from '@/format';

const RED = '#a8201a';
const pct = (v: number, d = 0) => `${v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`;
const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Distance to the last top, day by day, with the deepest point named. */
export default function FallChart({ fall }: { fall: Fall }) {
  const { points, worst } = fall;
  const years = [...new Set(points.map((p) => p.date.slice(0, 4)))].map((y) => points.find((p) => p.date.startsWith(y))!.date).filter((d) => Number(d.slice(5, 7)) === 1);
  const at = points.findIndex((p) => p.date === worst.date) / points.length;
  const ticks = niceTicks(Math.min(worst.pct, -5), 0, 4);
  // Under the point, clear of the curve, where there is room for it.
  const place = at > 0.08 && at < 0.92 && (worst.pct - ticks[0]) / -ticks[0] > 0.14 ? 'bottom' : at < 0.75 ? 'right' : 'left';
  return (
    <div className="mt-3 min-h-[260px] flex-1" role="img" aria-label={`Plus forte baisse : ${pct(worst.pct)} en ${month(worst.date)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
          <XAxis dataKey="date" ticks={years} tickFormatter={(d: string) => d.slice(0, 4)} tick={{ fontSize: 12, fill: 'rgb(var(--ink-muted))' }} tickMargin={8} axisLine={false} tickLine={false} />
          <YAxis domain={[ticks[0], 0]} ticks={ticks} tickFormatter={(v: number) => pct(v)} width={52} tick={{ fontSize: 12, fill: 'rgb(var(--ink-muted))' }} axisLine={false} tickLine={false} />
          <Tooltip content={chartTip({ title: (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST), value: (v) => pct(v, 1), name: () => 'Sous le plus haut' })} />
          <Area dataKey="pct" baseValue={0} stroke={RED} strokeWidth={1.6} fill={RED} fillOpacity={0.12} dot={false} isAnimationActive={false} />
          <ReferenceDot x={worst.date} y={worst.pct} r={5} fill={RED} stroke="rgb(var(--bg-card))" label={{ value: `${pct(worst.pct)} en ${month(worst.date)}`, position: place, fill: RED, fontSize: 13, fontWeight: 600 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
