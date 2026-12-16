import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { LineDividend } from '@/dividendStats';
import { projectDividends } from '@/dividendProjection';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { chartTip } from '@/components/ChartTip';
import { useLocalStorage } from '@/useLocalStorage';
import { colorAt } from '@/components/Donut';

type Saved = { saving?: string; share: number; divGrowth: number; priceGrowth: number; years: number; reinvest: boolean };
const num = (s: string) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const MAX_SERIES = 7;

/** What the dividends could bring later, from today's lines and a few hypotheses. */
export default function DividendProjectionCard({ lines, savingDefault }: { lines: LineDividend[]; savingDefault: number }) {
  const colors = useChartColors();
  const [s, setS] = useLocalStorage<Saved>('projection-dividendes-v1', { share: 50, divGrowth: 5, priceGrowth: 5, years: 20, reinvest: true });
  const saving = s.saving !== undefined ? num(s.saving) : savingDefault;
  const start = new Date().getFullYear();
  const paying = lines.filter((l) => l.perShare12 > 0);
  const res = useMemo(() => projectDividends(paying, { saving, sharePct: s.share, divGrowth: s.divGrowth, priceGrowth: s.priceGrowth, years: s.years, reinvest: s.reinvest }, start), [paying, saving, s, start]);
  if (!paying.length) return <p className="text-[13px] text-ink-muted">Aucune de tes lignes ne verse de dividende pour l’instant : rien à projeter.</p>;
  const top = res.perLine.slice(0, MAX_SERIES - 1);
  const rest = res.perLine.slice(MAX_SERIES - 1);
  const rows = res.rows.map((r) => {
    const o: Record<string, number> = { year: r.year };
    for (const l of top) o[l.key] = Math.round(r[l.key] ?? 0);
    if (rest.length) o.autres = Math.round(rest.reduce((a, l) => a + (r[l.key] ?? 0), 0));
    return o;
  });
  const series = [...top.map((l) => ({ key: l.key, name: l.name })), ...(rest.length ? [{ key: 'autres', name: `Autres (${rest.length})` }] : [])];
  const slider = (k: 'share' | 'divGrowth' | 'priceGrowth' | 'years', label: string, min: number, max: number, unit: (v: number) => string, title: string) => (
    <label className="block" title={title}>
      <div className="flex justify-between text-[13px]"><span className="text-ink">{label}</span><span className="num font-semibold text-brand">{unit(s[k])}</span></div>
      <input type="range" min={min} max={max} step={1} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} className="mt-1 w-full accent-[rgb(var(--brand))]" aria-label={label} />
    </label>
  );
  return (
    <div>
      <p className="text-[13px] text-ink-muted">
        Sur ton épargne de <strong className="text-ink">{eur0(saving)}/an</strong>, <strong className="text-ink">{s.share} %</strong> vont chaque année dans les {paying.length} lignes qui versent déjà un dividende, au prorata de leur valeur.
        Le dividende par action monte de <strong className="text-ink">{s.divGrowth} %/an</strong> et le cours de <strong className="text-ink">{s.priceGrowth} %/an</strong>. Les lignes sans dividende (ETF capitalisants…) ne comptent pas.
      </p>
      <div className="num mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg bg-bg-hover px-3 py-2"><div className="text-xs text-ink-muted">Aujourd’hui</div><div className="text-[16px] font-semibold text-ink">{eur0(res.today)}/an</div></div>
        <div className="rounded-lg bg-bg-hover px-3 py-2"><div className="text-xs text-ink-muted">En {start + s.years}</div><div className="text-[16px] font-semibold text-gain">{eur0(res.final)}/an</div><div className="text-xs text-ink-muted">soit {eur0(res.final / 12)}/mois</div></div>
        <div className="rounded-lg bg-bg-hover px-3 py-2"><div className="text-xs text-ink-muted">Cumulé sur {s.years} ans</div><div className="text-[16px] font-semibold text-ink">{eur0(res.cumulative)}</div></div>
        <div className="rounded-lg bg-bg-hover px-3 py-2"><div className="text-xs text-ink-muted">Investi en plus</div><div className="text-[16px] font-semibold text-ink">{eur0(res.invested)}</div><div className="text-xs text-ink-muted">{eur0(saving * s.share / 100)} par an</div></div>
      </div>
      <div className="mt-3 h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.grid} vertical={false} />
            <XAxis dataKey="year" tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} interval={s.years > 20 ? 4 : s.years > 10 ? 2 : 0} />
            <YAxis tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => (v >= 1000 ? `${fr(v / 1000, 1)} k` : String(v))} />
            <Tooltip content={chartTip({ title: (l) => String(l), value: (v) => eur0(v), name: (k) => series.find((x) => x.key === k)?.name ?? k,
              total: (r) => <span className="flex justify-between gap-3"><span className="text-ink-muted">Total</span><span className="font-semibold">{eur0(series.reduce((a, x) => a + (Number(r[x.key]) || 0), 0))}</span></span> })} />
            {series.map((x, i) => <Bar key={x.key} dataKey={x.key} stackId="d" fill={colorAt(i)} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">{series.map((x, i) => <span key={x.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: colorAt(i) }} />{x.name}</span>)}</div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {slider('share', 'Part de l’épargne pour ces lignes', 0, 100, (v) => `${v} % · ${eur0(saving * v / 100)}/an`, 'Part de ton épargne annuelle achetée chaque année dans les lignes à dividende')}
        {slider('years', 'Horizon', 1, 40, (v) => `${v} ans · ${start + v}`, 'Nombre d’années projetées')}
        {slider('divGrowth', 'Hausse du dividende', 0, 15, (v) => `${v} %/an`, 'Hausse du dividende par action chaque année (hypothèse)')}
        {slider('priceGrowth', 'Hausse du cours', 0, 15, (v) => `${v} %/an`, 'Hausse du cours chaque année (hypothèse) : un cours plus haut achète moins d’actions')}
        <label className="block" title="Ton épargne de l’année (par défaut : l’épargne prévue au budget × 12)"><span className="text-[13px] text-ink">Épargne par an (€)</span>
          <input inputMode="decimal" value={s.saving ?? String(Math.round(savingDefault))} onChange={(e) => setS({ ...s, saving: e.target.value })} className="input-base num mt-1 w-full text-right" /></label>
        <div className="flex items-end"><button onClick={() => setS({ ...s, reinvest: !s.reinvest })} role="switch" aria-checked={s.reinvest} className={`w-full rounded-lg border px-3 py-2 text-[13px] ${s.reinvest ? 'border-line-strong bg-bg-hover font-semibold text-ink' : 'border-line text-ink-muted'}`}
          title="Réinvestir : les dividendes (nets d’impôt hors PEA) rachètent des actions de la même ligne">Réinvestir les dividendes : {s.reinvest ? 'oui' : 'non'}</button></div>
      </div>
      {res.perLine.length > 0 && (
        <div className="mt-4">
          <div className="text-[13px] font-semibold text-ink">Détail par ligne en {start + s.years}</div>
          <ul className="num mt-1 divide-y divide-line-soft text-[13px]">
            {res.perLine.map((l, i) => (
              <li key={l.key} className="flex items-center justify-between gap-3 py-1.5">
                <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorAt(Math.min(i, MAX_SERIES - 1)) }} /><span className="min-w-0"><span className="block truncate text-ink">{l.name}</span><span className="text-xs text-ink-muted">{eur0(l.today)}/an aujourd’hui · +{eur0(l.invested)} investis</span></span></span>
                <span className="text-right"><span className="block font-semibold text-gain">{eur0(l.final)}/an</span><span className="text-xs text-ink-muted">{fr(l.qtyStart, 0)} → {fr(l.qtyEnd, 1)} actions</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-2 text-xs text-ink-muted">Simulation avec tes hypothèses, avant impôt (sauf les dividendes réinvestis hors PEA, nets de flat tax) : un dividende peut baisser ou être supprimé.</p>
    </div>
  );
}
