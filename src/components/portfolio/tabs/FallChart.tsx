import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Fall } from '@/portfolioRisk';
import { chartTip } from '@/components/ChartTip';
import { dayMonth } from '@/chartDates';
import { FIRST, fr, niceTicks } from '@/format';

const RED = '#a8201a';
const pct = (v: number, d = 0) => `${v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`;
const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

const monthOf = (iso: string) => dayMonth(iso).split('\u00a0')[1];

/** Distance to the last top, day by day, with the deepest point named. */
export default function FallChart({ fall }: { fall: Fall }) {
  const { points, worst } = fall;
  // A mark every quarter: the year in January, the month in the middle of the year (and in April and October when the history is short).
  const quarters = points.filter((p, i) => i > 0 && p.date.slice(0, 7) !== points[i - 1].date.slice(0, 7) && Number(p.date.slice(5, 7)) % 3 === 1).map((p) => p.date);
  const named = (d: string) => (d.slice(5, 7) === '01' ? d.slice(0, 4) : d.slice(5, 7) === '07' || quarters.length <= 9 ? monthOf(d) : '');
  const at = points.findIndex((p) => p.date === worst.date) / points.length;
  const ticks = niceTicks(Math.min(worst.pct, -5), 0, 4);
  // Under the point, clear of the curve, where there is room for it.
  const place = at > 0.08 && at < 0.92 && (worst.pct - ticks[0]) / -ticks[0] > 0.14 ? 'bottom' : at < 0.75 ? 'right' : 'left';
  return (
    <div className="mt-3 min-h-[260px] flex-1" role="img" aria-label={`Plus forte baisse : ${pct(worst.pct)} en ${month(worst.date)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 6, right: 22, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
          <XAxis dataKey="date" ticks={quarters} interval={0} tickFormatter={named} tickMargin={6} axisLine={{ stroke: 'rgb(var(--line-strong))' }} tickLine={{ stroke: 'rgb(var(--line-strong))' }}
            tick={({ x, y, payload }) => <text x={x} y={Number(y) + 10} textAnchor="middle" fontSize={12} fontWeight={String(payload.value).slice(5, 7) === '01' ? 600 : 400} fill={String(payload.value).slice(5, 7) === '01' ? 'rgb(var(--ink))' : 'rgb(var(--ink-muted))'}>{named(String(payload.value))}</text>} />
          <YAxis domain={[ticks[0], 0]} ticks={ticks} tickFormatter={(v: number) => pct(v)} width={52} tick={{ fontSize: 12, fill: 'rgb(var(--ink-muted))' }} axisLine={false} tickLine={false} />
          <Tooltip content={chartTip({ title: (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(...FIRST), value: (v) => pct(v, 1), name: () => 'Sous le plus haut' })} />
          <Area dataKey="pct" baseValue={0} stroke={RED} strokeWidth={1.6} fill={RED} fillOpacity={0.12} dot={false} isAnimationActive={false} />
          <ReferenceDot x={worst.date} y={worst.pct} r={5} fill={RED} stroke="rgb(var(--bg-card))" label={{ value: `${pct(worst.pct)} en ${month(worst.date)}`, position: place, fill: RED, fontSize: 13, fontWeight: 600 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
