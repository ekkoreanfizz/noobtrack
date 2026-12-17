import { ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import type { Candle } from '@/priceStats';
import { recordGap, rsi10 } from '@/chartPatterns';
import { dayLabel, pctS } from '@/components/analysis/fmt';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';
const RSI_HINT = 'RSI 10 jours : de 0 à 100, il compare les hausses et les baisses des 10 dernières séances. Sous 30, le titre a beaucoup baissé en peu de temps (« survendu » : le pessimisme domine) ; au-dessus de 70, il a beaucoup monté (« suracheté » : l’euphorie domine).';

/** The mood of the buyers (RSI 10 days, last 6 months) and the gap to the record high (up to 10 years). */
export default function RsiCard({ pts }: { pts: Candle[] }) {
  const cc = useChartColors();
  const r = rsi10(pts);
  const from = Math.max(0, pts.length - 126);
  const data = pts.slice(from).map((p, i) => ({ date: p.date, rsi: r[from + i] }));
  const last = r[r.length - 1];
  const mood = last === null ? null : last < 30 ? { t: 'survendu', d: 'le pessimisme domine', c: 'text-accent-red' } : last > 70 ? { t: 'suracheté', d: 'l’euphorie domine', c: 'text-gain' } : { t: 'neutre', d: 'ni panique ni euphorie', c: 'text-ink' };
  // The record over the history read (up to 10 years).
  const rec = recordGap(pts);
  const since = pts[0]?.date.slice(0, 4);
  return (
    <div className="num grid gap-3 sm:grid-cols-[2fr_1fr]">
      <div className={tile} title={RSI_HINT}>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xs text-ink-muted">Humeur des acheteurs · RSI 10 jours</div>
          {mood && <div className="text-[13px]"><b className={`text-[18px] ${mood.c}`}>{fr(last!, 0)}</b> <span className="text-ink-muted">{mood.t} · {mood.d}</span></div>}
        </div>
        <div className="mt-1 h-[90px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <ReferenceArea y1={70} y2={100} fill={cc.gain} fillOpacity={0.08} />
              <ReferenceArea y1={0} y2={30} fill={cc.loss} fillOpacity={0.08} />
              <XAxis dataKey="date" hide />
              <YAxis domain={[0, 100]} ticks={[30, 70]} width={48} tick={{ fill: cc.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 0), name: () => 'RSI 10 jours' })} />
              <Line dataKey="rsi" stroke={cc.text} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex justify-between text-[11.5px] text-ink-faint"><span>6 derniers mois · zone rouge = survendu (sous 30)</span><span>zone verte = suracheté (au-dessus de 70)</span></div>
      </div>
      <div className={tile} title="Écart entre le dernier cours et le plus haut cours de clôture connu">
        <div className="text-xs text-ink-muted">Par rapport à son record{since ? ` (depuis ${since})` : ''}</div>
        {rec && <>
          <div className="mt-0.5 text-[20px] font-semibold text-ink">{rec.pct > -1 ? 'Au plus haut' : pctS(rec.pct)}</div>
          <div className="mt-1 text-xs text-ink-muted">Record : {fr(rec.high, 2)} le {dayLabel(rec.date, true)}{rec.pct <= -1 && <><br />Il faudrait {pctS((1 / (1 + rec.pct / 100) - 1) * 100)} pour y revenir</>}</div>
        </>}
      </div>
    </div>
  );
}
