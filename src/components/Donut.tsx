import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import type { RepItem } from '@/components/Repartition';

const PALETTE = ['--brand', '--second', '--accent-blue', '--accent-teal', '--accent-violet', '--accent-amber', '--gain', '--bar', '--accent-red'];

/** Breakdown as a ring with its legend (label, amount, share). Grey for "Autres" / "Non renseigné". */
export default function Donut({ items, total }: { items: RepItem[]; total?: number }) {
  const colors = useChartColors();
  const sum = total ?? items.reduce((s, i) => s + i.value, 0);
  if (sum <= 0) return <p className="py-2 text-sm text-ink-faint">Rien à répartir pour l’instant.</p>;
  let k = 0;
  const data = items.filter((i) => i.value > 0.005).map((i) => ({ ...i, color: i.muted ? 'rgb(var(--cash))' : `rgb(var(${PALETTE[k++ % PALETTE.length]}))` }));
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="h-[150px] w-[150px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="58%" outerRadius="100%" stroke={colors.pieStroke} strokeWidth={2} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.label} fill={d.color} />)}
            </Pie>
            <Tooltip formatter={(v) => [`${eur0(Number(v))} · ${fr((Number(v) / sum) * 100, 1)} %`, '']} separator="" contentStyle={{ background: colors.tooltipBg, border: `1px solid ${colors.tooltipBorder}`, borderRadius: 8, fontSize: 13, color: colors.text }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="num min-w-[180px] flex-1 space-y-1 text-[13px]">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />
            <span className={`min-w-0 flex-1 truncate ${d.muted ? 'text-ink-muted' : 'text-ink'}`} title={d.label}>{d.label}</span>
            <span className="text-ink-muted">{eur0(d.value)}</span>
            <span className="w-12 text-right text-ink">{fr((d.value / sum) * 100, 1)}&nbsp;%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
