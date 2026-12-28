import { F } from '@/forme';
import { useState } from 'react';
import { Area, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
const KEY = 'noobtrack-rsi-jours', USUAL = 10, MIN = 2, MAX = 100;
const valid = (n: number) => Number.isInteger(n) && n >= MIN && n <= MAX;
const savedDays = () => { const n = Number(store.getItem(KEY)); return valid(n) ? n : USUAL; };

/** The RSI over the last 6 months, on the number of days chosen. */
export default function RsiCard({ pts }: { pts: Candle[] }) {
  const cc = useChartColors();
  const [days, setDays] = useState(savedDays);
  const [text, setText] = useState(String(days));
  // The curve follows as soon as the number is a possible one; anything else is put back when leaving the box.
  const type = (t: string) => { const clean = t.replace(/\D/g, '').slice(0, 3), n = Number(clean); setText(clean); if (valid(n)) { setDays(n); store.setItem(KEY, String(n)); } };
  const r = rsi(pts, days);
  const from = Math.max(0, pts.length - 126);
  const data = pts.slice(from).map((p, i) => ({ date: p.date, rsi: r[from + i] }));
  const months = monthTicks(data.map((d) => d.date));
  // The line itself turns red above 70 and green under 30: the gradient covers its own height, from its highest to its lowest value.
  const seen = data.map((d) => d.rsi).filter((v): v is number => v !== null), high = Math.max(...seen), low = Math.min(...seen);
  const cut = (v: number) => Math.min(1, Math.max(0, high > low ? (high - v) / (high - low) : 0));
  const stops: [number, string][] = [...(high > 70 ? [[0, cc.loss], [cut(70), cc.loss]] as [number, string][] : []), [cut(70), cc.text], [cut(30), cc.text], ...(low < 30 ? [[cut(30), cc.gain], [1, cc.gain]] as [number, string][] : [])];
  // What sticks out of the zone is filled: over 70 down to 70, under 30 up to 30 (same trick, on the height of each area).
  const edge = (limit: number) => { const top = Math.max(high, limit), bottom = Math.min(low, limit); return top > bottom ? (top - limit) / (top - bottom) : 0; };
  const flat = high > 70 ? cc.loss : high < 30 ? cc.gain : cc.text;
  const last = r[r.length - 1];
  const mood = last === null ? null : last < 30 ? { t: 'Survendu', d: 'le pessimisme domine', c: 'bg-gain text-white', p: cc.gain } : last > 70 ? { t: 'Suracheté', d: 'l’euphorie domine', c: 'bg-accent-red text-white', p: cc.loss } : { t: 'Neutre', d: 'ni panique ni euphorie', c: 'bg-bg-hover text-ink', p: cc.text };
  return (
    <div className="num h-full">
      <div className={`${tile} flex h-full flex-col`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-ink-muted"><b className="text-[16px] font-semibold text-ink">RSI</b>
            <input inputMode="numeric" value={text} onChange={(e) => type(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => setText(String(days))} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              aria-label="Nombre de jours du RSI" title={`De ${MIN} à ${MAX} jours`} className="input-base num w-[58px] rounded-lg px-2 py-1 text-center text-[14px] font-semibold" /><span className="text-[13px]">jours{F() === 'F' && ' · 6 derniers mois'}</span><Help text={HELP.rsi} /></div>
          {mood && <div className="flex items-center gap-2.5 text-[13px] text-ink-muted">{mood.d}<span className={`flex items-baseline gap-2 rounded-full px-4 py-1 font-semibold ${mood.c}`}><b className="text-[22px] leading-tight">{fr(last!, 0)}</b><span className="text-[14px]">{mood.t}</span></span></div>}
        </div>
        <div className="mt-1 flex-1" style={{ minHeight: F() === 'F' ? 110 : F() ? 150 : 230 }}>
          <ResponsiveContainer width="100%" height="100%" minHeight={F() === 'F' ? 110 : F() ? 150 : 230}>
            <ComposedChart data={data} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
              <defs><linearGradient id="rsiLine" x1="0" y1="0" x2="0" y2="1">
                {stops.map(([at, color], i) => <stop key={i} offset={at} stopColor={color} />)}
              </linearGradient>
                <linearGradient id="rsiHigh" x1="0" y1="0" x2="0" y2="1"><stop offset={edge(70)} stopColor={cc.loss} stopOpacity={0.55} /><stop offset={edge(70)} stopColor={cc.loss} stopOpacity={0} /></linearGradient>
                <linearGradient id="rsiLow" x1="0" y1="0" x2="0" y2="1"><stop offset={edge(30)} stopColor={cc.gain} stopOpacity={0} /><stop offset={edge(30)} stopColor={cc.gain} stopOpacity={0.55} /></linearGradient></defs>
              <ReferenceArea y1={70} y2={100} fill={cc.loss} fillOpacity={0.16} />
              <ReferenceArea y1={0} y2={30} fill={cc.gain} fillOpacity={0.16} />
              <ReferenceLine y={70} stroke={cc.loss} strokeDasharray="5 4" strokeWidth={1.5} />
              <ReferenceLine y={30} stroke={cc.gain} strokeDasharray="5 4" strokeWidth={1.5} />
              <XAxis dataKey="date" ticks={months} tickFormatter={axisDate(data[0]?.date ?? '', data.at(-1)?.date ?? '')} tick={{ fill: cc.muted, fontSize: 11 }} height={18} interval={months ? 0 : 'preserveStartEnd'} minTickGap={30} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} ticks={[0, 30, 50, 70, 100]} interval={0} width={34} tick={{ fill: cc.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 0), name: () => `RSI ${days} jours` })} />
              {high > 70 && <Area dataKey="rsi" baseValue={70} stroke="none" fill="url(#rsiHigh)" fillOpacity={1} activeDot={false} tooltipType="none" isAnimationActive={false} />}
              {low < 30 && <Area dataKey="rsi" baseValue={30} stroke="none" fill="url(#rsiLow)" fillOpacity={1} activeDot={false} tooltipType="none" isAnimationActive={false} />}
              <Line dataKey="rsi" stroke={high > low ? 'url(#rsiLine)' : flat} strokeWidth={2.6} dot={false} isAnimationActive={false} />
              {mood && <ReferenceDot x={data.at(-1)!.date} y={last!} r={6} fill={mood.p} stroke={cc.bg} strokeWidth={2.5} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div style={F() === 'F' ? { display: 'none' } : undefined} className="mt-1 flex gap-5 text-[12.5px] text-ink-muted"><span><b className="text-gain">●</b> survendu (sous 30)</span><span><b className="text-accent-red">●</b> suracheté (au-dessus de 70)</span><span className="ml-auto">{F() ? 'jour par jour, sur les 6 derniers mois' : '6 derniers mois'}</span></div>
      </div>
    </div>
  );
}
