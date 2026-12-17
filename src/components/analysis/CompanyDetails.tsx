import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Check, Minus, X } from 'lucide-react';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { fr } from '@/format';
import type { Test, YearFigures } from '@/company';

const card = 'rounded-xl border border-line bg-bg-card px-4 py-3';
/** In billions when big, else in millions. */
export const money = (x: number, big: boolean) => (big ? `${fr(x / 1e9, 1)}\u00a0Md` : `${fr(x / 1e6, 0)}\u00a0M`);

/** Sales and profit of each year of the reports, and the detail of the solidity note. */
export default function CompanyDetails({ years, tests, ccy }: { years: YearFigures[]; tests: Test[]; ccy: string }) {
  const cc = useChartColors();
  const big = Math.max(...years.map((y) => Math.abs(y.revenue ?? 0))) >= 5e9;
  const unit = big ? 'milliards' : 'millions';
  const k = big ? 1e9 : 1e6;
  const data = years.map((y) => ({ year: y.end.slice(0, 4), ventes: y.revenue !== undefined ? y.revenue / k : null, benefice: y.netIncome !== undefined ? y.netIncome / k : null }));
  return (
    <div className={card}>
      <h3 className="text-[15px] font-semibold text-ink">Ventes et bénéfice sur {years.length} an{years.length > 1 ? 's' : ''}</h3>
      <p className="text-xs text-ink-muted">en {unit} ({ccy}) · gris = chiffre d’affaires · vert = bénéfice net (part du groupe)</p>
      <div className="mt-2 h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={cc.grid} vertical={false} />
            <XAxis dataKey="year" tick={{ fill: cc.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: cc.muted, fontSize: 11 }} width={44} axisLine={false} tickLine={false} tickFormatter={(v: number) => fr(v, 0)} />
            <Tooltip content={chartTip({ title: (d) => `Année ${d}`, value: (v) => `${fr(v, big ? 2 : 0)} ${big ? 'Md' : 'M'} ${ccy}`, name: (n) => (n === 'ventes' ? 'Chiffre d’affaires' : 'Bénéfice net') })} />
            <Bar dataKey="ventes" fill="rgb(var(--line-strong))" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="benefice" fill={cc.gain} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <h4 className="mt-3 text-[13.5px] font-semibold text-ink">Détail de la note de solidité</h4>
      <ul className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-2" aria-label="Tests de solidité">
        {tests.map((t) => (
          <li key={t.label} className="flex items-start gap-1.5 text-[13px] text-ink" title={t.hint}>
            {t.ok === null ? <Minus size={15} className="mt-0.5 shrink-0 text-ink-faint" /> : t.ok ? <Check size={15} className="mt-0.5 shrink-0 text-gain" /> : <X size={15} className="mt-0.5 shrink-0 text-accent-red" />}
            <span className={t.ok === null ? 'text-ink-faint' : ''}>{t.label}{t.ok === null && ' (chiffre non publié)'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
