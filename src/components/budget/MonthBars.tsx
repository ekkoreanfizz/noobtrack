import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTip } from '@/components/ChartTip';
import TipLines from '@/components/TipLines';
import { barScale } from '@/curveScale';
import { eur0 } from '@/format';
import { useChartColors } from '@/theme';

const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export interface MonthBar { month: number; value: number; income: number; spent: number; saved: number; /** From a statement, not from the planned amounts. */ real?: boolean }

/** What is left month by month; a click opens the month. `band`: drawn on the coloured band of the page. */
export default function MonthBars({ months, current, onMonth, band = false, height }: { months: MonthBar[]; current?: number; onMonth?: (m: number) => void; band?: boolean; height: number | string }) {
  const cc = useChartColors();
  const bars = months.map((m) => ({ ...m, label: SHORT[m.month], value: Math.round(m.value) }));
  const scale = barScale(bars.map((b) => b.value)), ink = band ? '#e0cfbd' : cc.muted;
  const color = (b: MonthBar) => (band
    ? b.value < 0 ? '#ffb4a3' : b.month === current ? '#ffffff' : 'rgba(255,255,255,0.35)'
    : b.value < 0 ? cc.loss : cc.brand);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={bars} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={ink} strokeOpacity={0.22} />
          <XAxis dataKey="label" tick={{ fill: ink, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis domain={scale.domain} ticks={scale.ticks} tickFormatter={scale.label} width={scale.width} tick={{ fill: ink, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: band ? 'rgba(255,255,255,0.08)' : 'rgba(128,128,128,0.08)' }} content={chartTip({ title: (l) => { const b = bars.find((x) => x.label === l); return band ? String(l) : `${l} · ${b?.real ? 'réel' : 'prévu'}`; }, value: (v) => eur0(v), name: () => 'Reste libre', total: (r) => <TipLines keep lines={[{ label: 'Revenus', value: Number(r.income) }, { label: 'Dépenses', value: -Number(r.spent) }, { label: 'Épargne', value: -Number(r.saved) }]} /> })} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {bars.map((b) => <Cell key={b.month} onClick={() => onMonth?.(b.month)} className={onMonth ? 'cursor-pointer' : ''} fill={color(b)} fillOpacity={band || b.real ? 1 : 0.28} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
