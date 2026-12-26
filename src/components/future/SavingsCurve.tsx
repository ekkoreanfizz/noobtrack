import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { realRate, type savedParts } from '@/retirement';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { chartTip } from '@/components/ChartTip';
import { project } from '@/components/Projection';
import { DashCard } from '@/components/dashboard/DashCard';

/** The savings until the day of leaving, with the figures and the scenario of the band above: what is paid in, and what it earns. */
export default function SavingsCurve({ parts, monthly, rate, inflation, years, age }: { parts: ReturnType<typeof savedParts>; monthly: number; rate: number; inflation: number; years: number; age?: number }) {
  const colors = useChartColors();
  const { livrets, livretRate, invested } = parts;
  const rows = useMemo(() => {
    const a = project(livrets, 0, realRate(livretRate, inflation), years), b = project(invested, monthly, realRate(rate, inflation), years);
    return a.map((d, i) => { const value = d.value + b[i].value, paid = Math.min(d.paid + b[i].paid, value); return { x: (age ?? 0) + d.year, verse: Math.round(paid), gains: Math.round(value - paid) }; });
  }, [livrets, livretRate, invested, monthly, rate, inflation, years, age]);
  const last = rows[rows.length - 1], step = years <= 10 ? 1 : years <= 20 ? 2 : 5, first = rows[0].x;
  const ticks = rows.map((d) => d.x).filter((x) => x === first || x === last.x || (x % step === 0 && x - first >= step / 2 && last.x - x >= step / 2));
  const when = (x: number) => (x === first ? 'Aujourd’hui' : age !== undefined ? `À ${x} ans` : `Dans ${x} an${x > 1 ? 's' : ''}`);
  return (
    <DashCard label="Ton épargne année par année">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Ton épargne retraite, année par année</h2>
          <div className="num mt-1 flex items-baseline gap-2"><span className="font-display text-[28px] font-semibold leading-tight text-ink">{eur0(last.verse + last.gains)}</span><span className="text-[13px] text-ink-muted">{when(last.x).toLowerCase()}</span></div>
        </div>
        <div className="num flex gap-x-5 pt-0.5 text-[13px] text-ink-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-cash/50" />Mis de côté <b className="font-semibold text-ink">{eur0(last.verse)}</b></span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-gain/50" />Gains <b className="font-semibold text-gain">{eur0(last.gains)}</b></span>
        </div>
      </div>
      <div className="mt-3 h-[210px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 22, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.grid} vertical={false} />
            <XAxis dataKey="x" type="number" domain={[first, last.x]} ticks={ticks} interval={0} tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(x) => (x === first ? 'Auj.' : `${x} ans`)} />
            <YAxis tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickCount={4} tickFormatter={(v) => (v >= 1e6 ? `${fr(v / 1e6, 1)} M` : v === 0 ? '0' : `${Math.round(v / 1000)} k`)} />
            <Tooltip content={chartTip({
              title: (l) => when(Number(l)), value: (v) => eur0(v), name: (k) => (k === 'verse' ? 'Mis de côté' : 'Gains'),
              total: (r) => <span className="flex justify-between gap-3"><span className="text-ink-muted">Total</span><span className="font-semibold">{eur0((Number(r.verse) || 0) + (Number(r.gains) || 0))}</span></span>,
            })} />
            <Area type="monotone" dataKey="verse" stackId="1" stroke="rgb(var(--cash))" fill="rgb(var(--cash))" fillOpacity={0.35} />
            <Area type="monotone" dataKey="gains" stackId="1" stroke="rgb(var(--gain))" strokeWidth={2} fill="rgb(var(--gain))" fillOpacity={0.4} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </DashCard>
  );
}
