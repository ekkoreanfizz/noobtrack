import { useState } from 'react';
import { ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisDate, monthTicks } from '@/chartDates';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import type { Candle } from '@/priceStats';
import { rsi } from '@/priceStats';
import { store } from '@/store';
import { dayLabel } from '@/components/analysis/fmt';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';

/** Days of the RSI: chosen on the card, kept for every title. The badges and signals of the app stay on 10 days. */
const KEY = 'noobtrack-rsi-jours', USUAL = 10, MIN = 2, MAX = 50;
const savedDays = () => { const n = Number(store.getItem(KEY)); return Number.isInteger(n) && n >= MIN && n <= MAX ? n : USUAL; };
const step = 'grid h-5 w-5 place-items-center rounded-full border border-line-strong/60 text-[13px] leading-none text-ink hover:bg-bg-hover disabled:opacity-40';

/** The RSI over the last 6 months, on the number of days chosen. */
export default function RsiCard({ pts }: { pts: Candle[] }) {
  const cc = useChartColors();
  const [days, setDays] = useState(savedDays);
  const pick = (n: number) => { setDays(n); store.setItem(KEY, String(n)); };
  const r = rsi(pts, days);
  const from = Math.max(0, pts.length - 126);
  const data = pts.slice(from).map((p, i) => ({ date: p.date, rsi: r[from + i] }));
  const months = monthTicks(data.map((d) => d.date));
  // The line itself turns red above 70 and green under 30: the gradient covers its own height, from its highest to its lowest value.
  const seen = data.map((d) => d.rsi).filter((v): v is number => v !== null), high = Math.max(...seen), low = Math.min(...seen);
  const cut = (v: number) => Math.min(1, Math.max(0, high > low ? (high - v) / (high - low) : 0));
  const stops: [number, string][] = [...(high > 70 ? [[0, cc.loss], [cut(70), cc.loss]] as [number, string][] : []), [cut(70), cc.text], [cut(30), cc.text], ...(low < 30 ? [[cut(30), cc.gain], [1, cc.gain]] as [number, string][] : [])];
  const flat = high > 70 ? cc.loss : high < 30 ? cc.gain : cc.text;
  const last = r[r.length - 1];
  const mood = last === null ? null : last < 30 ? { t: 'survendu', d: 'le pessimisme domine', c: 'text-gain' } : last > 70 ? { t: 'suracheté', d: 'l’euphorie domine', c: 'text-accent-red' } : { t: 'neutre', d: 'ni panique ni euphorie', c: 'text-ink' };
  return (
    <div className="num">
      <div className={tile}>
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted"><b className="text-[13px] font-semibold text-ink">RSI</b>
            <button type="button" onClick={() => pick(days - 1)} disabled={days <= MIN} aria-label="Un jour de moins" className={step}>−</button>
            <span aria-live="polite" className="min-w-[50px] text-center font-semibold text-ink">{days} jours</span>
            <button type="button" onClick={() => pick(days + 1)} disabled={days >= MAX} aria-label="Un jour de plus" className={step}>+</button>
            {days !== USUAL && <button type="button" onClick={() => pick(USUAL)} className="font-semibold text-brand hover:underline">Revenir à {USUAL}</button>}<Help text={HELP.rsi} /></div>
          {mood && <div className="text-[13px]"><b className={`text-[18px] ${mood.c}`}>{fr(last!, 0)}</b> <span className="text-ink-muted">{mood.t} · {mood.d}</span></div>}
        </div>
        <div className="mt-1 h-[108px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="rsiLine" x1="0" y1="0" x2="0" y2="1">
                {stops.map(([at, color], i) => <stop key={i} offset={at} stopColor={color} />)}
              </linearGradient></defs>
              <ReferenceArea y1={70} y2={100} fill={cc.loss} fillOpacity={0.08} />
              <ReferenceArea y1={0} y2={30} fill={cc.gain} fillOpacity={0.08} />
              <XAxis dataKey="date" ticks={months} tickFormatter={axisDate(data[0]?.date ?? '', data.at(-1)?.date ?? '')} tick={{ fill: cc.muted, fontSize: 11 }} height={18} interval={months ? 0 : 'preserveStartEnd'} minTickGap={30} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} ticks={[30, 70]} width={48} tick={{ fill: cc.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 0), name: () => `RSI ${days} jours` })} />
              <Line dataKey="rsi" stroke={high > low ? 'url(#rsiLine)' : flat} strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex justify-between text-[11.5px] text-ink-faint"><span>6 derniers mois · vert = survendu (sous 30)</span><span>rouge = suracheté (au-dessus de 70)</span></div>
      </div>
    </div>
  );
}
