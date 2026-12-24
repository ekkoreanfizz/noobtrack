import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { chartTip } from '@/components/ChartTip';
import { realRate } from '@/retirement';
import { project } from '@/components/Projection';

export const SCENARIOS = [
  { key: 'low', label: 'Prudent', color: '#BA7517' },
  { key: 'mid', label: 'Moyen', color: '#378ADD' },
  { key: 'high', label: 'Optimiste', color: '#1D9E75' },
] as const;
export type ScenarioRates = { low: string; mid: string; high: string };
export const DEFAULT_RATES: ScenarioRates = { low: '3', mid: '6', high: '9' };
const num = (s: string) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Three rates side by side: the same start and payments, a careful, a middle and a hopeful return. */
export default function ProjectionScenarios({ start, monthly, years, rates, setRate, age, inflation }: {
  start: number; monthly: number; years: number; rates: ScenarioRates; setRate: (k: keyof ScenarioRates, v: string) => void; age: number | null; inflation: number;
}) {
  const colors = useChartColors();
  const runs = useMemo(() => SCENARIOS.map((s) => project(start, monthly, realRate(num(rates[s.key]), inflation), years)), [start, monthly, rates, years, inflation]);
  const label = (y: number) => (age !== null ? `${age + y} ans` : y === 0 ? 'Auj.' : `${y} an${y > 1 ? 's' : ''}`);
  const rows = runs[0].map((d, i) => ({ an: label(d.year), verse: Math.round(d.paid), low: Math.round(runs[0][i].value), mid: Math.round(runs[1][i].value), high: Math.round(runs[2][i].value) }));
  const paid = runs[0][runs[0].length - 1].paid;
  const step = years <= 10 ? 1 : years <= 20 ? 2 : 5;
  return (
    <div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {SCENARIOS.map((s, i) => {
          const end = runs[i][runs[i].length - 1].value;
          return (
            <div key={s.key} className="rounded-lg border border-line px-3 py-2" style={{ borderTop: `3px solid ${s.color}` }}>
              <label className="flex items-center justify-between gap-2 text-xs text-ink-muted" title={`Rendement par an du scénario ${s.label.toLowerCase()} : une hypothèse, à régler toi-même`}>
                <span>{s.label}</span>
                <span className="flex items-center gap-1"><input inputMode="decimal" value={rates[s.key]} onChange={(e) => setRate(s.key, e.target.value)} aria-label={`Rendement ${s.label.toLowerCase()} (% par an)`} className="input-base num h-7 w-14 px-1.5 text-right text-xs" />%/an</span>
              </label>
              <div className="font-display num mt-1 text-[20px] font-semibold text-ink">{eur0(end)}</div>
              <div className="num text-xs text-ink-muted">dont {eur0(Math.max(0, end - paid))} de gains</div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 h-[190px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 6, right: 22, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.grid} vertical={false} />
            <XAxis dataKey="an" tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} ticks={rows.filter((_, i) => i % step === 0).map((r) => r.an)} interval={0} />
            <YAxis tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => (v >= 1e6 ? `${fr(v / 1e6, 1)} M` : `${Math.round(v / 1000)} k`)} />
            <Tooltip content={chartTip({
              title: (l) => (String(l) === 'Auj.' ? 'Aujourd’hui' : age !== null ? `À ${String(l)}` : `Dans ${String(l)}`),
              value: (v) => eur0(v),
              name: (k) => (k === 'verse' ? 'Versé' : SCENARIOS.find((s) => s.key === k)?.label ?? String(k)),
            })} />
            {SCENARIOS.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} dot={false} />)}
            <Line type="monotone" dataKey="verse" stroke={colors.muted} strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {SCENARIOS.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: s.color }} />{s.label} ({fr(num(rates[s.key]), 1)}&nbsp;%)</span>)}
        <span className="flex items-center gap-1.5"><span className="h-0 w-3 border-t border-dashed border-ink-muted" />Versé, sans gains ({eur0(paid)})</span>
      </div>
    </div>
  );
}
