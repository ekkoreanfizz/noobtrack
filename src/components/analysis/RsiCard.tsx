import { ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisDate, monthTicks } from '@/chartDates';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import type { Candle } from '@/priceStats';
import { rsi10 } from '@/chartPatterns';
import { dayLabel } from '@/components/analysis/fmt';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';

/** The mood of the buyers (RSI 10 days, last 6 months). */
export default function RsiCard({ pts }: { pts: Candle[] }) {
  const cc = useChartColors();
  const r = rsi10(pts);
  const from = Math.max(0, pts.length - 126);
  const data = pts.slice(from).map((p, i) => ({ date: p.date, rsi: r[from + i] }));
  const months = monthTicks(data.map((d) => d.date));
  const last = r[r.length - 1];
  const mood = last === null ? null : last < 30 ? { t: 'survendu', d: 'le pessimisme domine', c: 'text-accent-red' } : last > 70 ? { t: 'suracheté', d: 'l’euphorie domine', c: 'text-gain' } : { t: 'neutre', d: 'ni panique ni euphorie', c: 'text-ink' };
  return (
    <div className="num">
      <div className={tile}>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xs text-ink-muted">Humeur des acheteurs · RSI 10 jours<Help text={HELP.rsi} /></div>
          {mood && <div className="text-[13px]"><b className={`text-[18px] ${mood.c}`}>{fr(last!, 0)}</b> <span className="text-ink-muted">{mood.t} · {mood.d}</span></div>}
        </div>
        <div className="mt-1 h-[108px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <ReferenceArea y1={70} y2={100} fill={cc.gain} fillOpacity={0.08} />
              <ReferenceArea y1={0} y2={30} fill={cc.loss} fillOpacity={0.08} />
              <XAxis dataKey="date" ticks={months} tickFormatter={axisDate(data[0]?.date ?? '', data.at(-1)?.date ?? '')} tick={{ fill: cc.muted, fontSize: 11 }} height={18} interval={months ? 0 : 'preserveStartEnd'} minTickGap={30} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} ticks={[30, 70]} width={48} tick={{ fill: cc.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 0), name: () => 'RSI 10 jours' })} />
              <Line dataKey="rsi" stroke={cc.text} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex justify-between text-[11.5px] text-ink-faint"><span>6 derniers mois · zone rouge = survendu (sous 30)</span><span>zone verte = suracheté (au-dessus de 70)</span></div>
      </div>
    </div>
  );
}
