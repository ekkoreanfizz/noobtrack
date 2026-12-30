import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import TipLines, { type TipLine } from '@/components/TipLines';
import { dayFr, dayMonth, dayMs, monthYear, msDay, timeAxis } from '@/chartDates';
import { amountScale, extremes } from '@/curveScale';
import { eur0 } from '@/format';

/** Colours on a coloured band, and on a white card. */
const BAND = { line: '#fff', ink: '#e0cfbd', text: '#fff', halo: 'rgb(var(--band-2))', grid: 0.14, high: '#c9f0d6', low: '#ffc9c2' };
const CARD = { line: 'rgb(var(--brand))', ink: 'rgb(var(--ink-muted))', text: 'rgb(var(--ink))', halo: 'rgb(var(--bg-card))', grid: 0.16, high: 'rgb(var(--gain))', low: 'rgb(var(--accent-red))' };
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
/** Up to this many recorded days, each one has its dot: between two dots, the line only joins them. */
const DOTS = 31;

/** Name of a point, kept inside the curve at both ends. */
function PointLabel({ viewBox, text, above, side, c }: { c: typeof BAND; viewBox?: { x?: number; y?: number; width?: number; height?: number }; text: string; above: boolean; side: 'start' | 'middle' | 'end' }) {
  const x = (viewBox?.x ?? 0) + (viewBox?.width ?? 0) / 2, y = (viewBox?.y ?? 0) + (viewBox?.height ?? 0) / 2;
  return <text x={x} y={above ? y - 11 : y + 20} textAnchor={side} fill={c.text} fontSize={11.5} fontWeight={600} stroke={c.halo} strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{text}</text>;
}

/**
 * The app's curve of an amount: a scale in euros, the days at their real distance, the highest and lowest points
 * named, a dot on today, and in the bubble the change since the day recorded before.
 */
export default function AmountCurve({ rows, today, name, steps, monthly, onCard, print, noExtremes, why }: {
  rows: { date: string; value: number }[]; today: string; name: (date: string) => string;
  /** The amount only changes on the days given (livrets): flat from one to the next. */
  steps?: boolean;
  /** One row a month (its last day, then today): each point has its month under it. */
  monthly?: boolean;
  /** Leaves out « Plus haut » and « Plus bas » (overview, asked by Aubin). */
  noExtremes?: boolean;
  /** What moved between two recorded days, written in the bubble. */
  why?: (date: string, before: string) => TipLine[];
  /** Drawn on a white card instead of a coloured band. */
  onCard?: boolean;
  /** Fixed size while the page is printed (a responsive chart keeps the screen's). */
  print?: { width: number; height: number };
}) {
  const c = onCard ? CARD : BAND, fill = onCard ? 'cardFill' : 'bandFill';
  const data = rows.map((r, i) => ({ ...r, t: dayMs(r.date), before: rows[i - 1] }));
  const first = data[0], last = data[data.length - 1], marks = noExtremes ? null : extremes(data);
  const scale = amountScale(data.map((d) => d.value)), axis = timeAxis(first.date, last.date, 8);
  const side = (t: number) => { const at = (t - first.t) / (last.t - first.t); return at < 0.12 ? 'start' : at > 0.88 ? 'end' : 'middle'; };
  // Short curve: the days are counted back from the last one, so that today always has its label.
  const span = Math.round((last.t - first.t) / 864e5), step = Math.max(1, Math.ceil(span / 8));
  const ticks = span > 92 ? axis.ticks : Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => last.t - i * step * 864e5).reverse();
  const every = Math.ceil(data.length / 13), months = data.filter((_, i) => (data.length - 1 - i) % every === 0)
    // Today and the start of the period, when they sit too close to the month beside them, leave it their place.
    .filter((d, i, all) => !(i === 0 && all.length > 2 && (all[1].date.slice(0, 7) === d.date.slice(0, 7) || all[1].t - d.t < (last.t - first.t) / 26))).map((d) => d.t);
  const tick = (t: number) => (msDay(t) === today ? 'aujourd’hui' : monthly ? (every > 1 || t === months[0] || msDay(t).slice(5, 7) === '01' ? monthYear(msDay(t)) : monthYear(msDay(t)).slice(0, -3)) : axis.tickFormatter(t));
  const year = (d: string) => (d.slice(0, 4) === today.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`);
  const bubble = chartTip({
    title: (t) => `${dayFr(msDay(Number(t)))}${year(msDay(Number(t)))}`, value: (v) => eur0(v), name: (_, p) => name(String(p.payload?.date)),
    total: (r) => {
      const b = r.before as { date: string; value: number } | undefined, moved = b && why ? why(String(r.date), b.date) : [];
      return b ? <><b className="font-medium">{signed(Number(r.value) - b.value)}</b> <span className="text-ink-muted">depuis le {dayMonth(b.date)}{year(b.date)}</span>{moved.length === 1 ? <div className="text-ink-muted">{moved[0].label} seulement</div> : <TipLines sign lines={moved} />}</> : <span className="text-ink-muted">Premier jour de la courbe</span>;
    },
  });
  const chart = (
    <AreaChart {...print} data={data} margin={{ top: 4, right: 32, left: 0, bottom: 0 }}>
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c.line} stopOpacity={0.2} /><stop offset="100%" stopColor={c.line} stopOpacity={0} /></linearGradient></defs>
      <CartesianGrid syncWithTicks vertical={false} stroke={c.line} strokeOpacity={c.grid} />
      <XAxis {...axis} ticks={monthly ? months : ticks} tickFormatter={tick} tick={{ fill: c.ink, fontSize: 11 }} minTickGap={12} {...(monthly ? { interval: 0 as const } : {})} axisLine={{ stroke: c.line, strokeOpacity: 0.3 }} tickLine={{ stroke: c.line, strokeOpacity: 0.3 }} />
      <YAxis ticks={scale.ticks} domain={scale.domain} interval={0} width={Math.max(...scale.ticks.map((v) => scale.label(v).length)) * 6.4 + 14} tick={{ fill: c.ink, fontSize: 11 }} tickFormatter={scale.label} axisLine={false} tickLine={false} />
      <Tooltip cursor={{ stroke: c.line, strokeOpacity: 0.55, strokeDasharray: '3 3' }} content={(p) => bubble({ active: p.active, label: p.label, payload: p.payload?.map((x) => ({ ...x, name: String(x.name ?? ''), dataKey: 'value', color: 'rgb(var(--brand))' })) as never })} />
      <Area type={steps ? 'stepAfter' : 'linear'} baseValue={scale.domain[0]} dataKey="value" stroke={c.line} strokeWidth={2.2} fill={`url(#${fill})`} isAnimationActive={false}
        dot={data.length <= (monthly ? 2 * DOTS : DOTS) ? { r: 2.6, fill: c.line, stroke: 'none', fillOpacity: 1 } : false} activeDot={{ r: 5, fill: c.line, stroke: c.halo, strokeWidth: 2 }} />
      <ReferenceDot x={last.t} y={last.value} r={5} fill={c.line} stroke={c.halo} strokeWidth={2} />
      {marks && <ReferenceDot x={marks.high.t} y={marks.high.value} r={4.5} fill={c.high} stroke={c.halo} strokeWidth={2} label={<PointLabel c={c} above side={side(marks.high.t)} text={`Plus haut ${eur0(marks.high.value)}`} />} />}
      {marks && <ReferenceDot x={marks.low.t} y={marks.low.value} r={4.5} fill={c.low} stroke={c.halo} strokeWidth={2} label={<PointLabel c={c} above={false} side={side(marks.low.t)} text={`Plus bas ${eur0(marks.low.value)}`} />} />}
    </AreaChart>
  );
  return print ? chart : <ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer>;
}
