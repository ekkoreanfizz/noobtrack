import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { realRate, SCENARIOS, type savedParts, type ScenarioKey } from '@/retirement';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { useLocalStorage } from '@/useLocalStorage';
import { chartTip } from '@/components/ChartTip';
import { project } from '@/components/Projection';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import Help from '@/components/analysis/Help';
import { str } from '@/components/future/fields';

type View = 'detail' | 'three';
const PARTS = [
  { key: 'verse', label: 'Mis de côté', dot: 'bg-cash/50', text: 'text-ink', hint: 'Ce que tu as déjà et ce que tu ajoutes chaque mois' },
  { key: 'simple', label: 'Intérêts', dot: 'bg-gain/30', text: 'text-gain', hint: 'Ce que rapporte l’argent que tu as mis de côté' },
  { key: 'compose', label: 'Intérêts composés', dot: 'bg-gain/70', text: 'text-gain', hint: 'Les intérêts que rapportent tes intérêts, année après année' },
] as const;

const VIEWS: { id: View; label: string }[] = [{ id: 'detail', label: 'Intérêts' }, { id: 'three', label: '3 scénarios' }];

/** The retirement savings year after year, with the figures and the scenario of the band above: what is put aside, its interest, and the interest on that interest. */
export default function SavingsCurve({ parts, monthly, rates, scenario, inflation, leaveIn, age }: { parts: ReturnType<typeof savedParts>; monthly: number; rates: Record<ScenarioKey, number>; scenario: ScenarioKey; inflation: number; /** Years left before leaving, once known. */ leaveIn?: number; age?: number }) {
  const colors = useChartColors();
  const [view, setView] = useLocalStorage<View>('avenir-courbe', 'detail');
  const years = leaveIn || 30;
  const { livrets, livretRate, invested } = parts;
  const runs = useMemo(() => {
    const a = project(livrets, 0, realRate(livretRate, inflation), years);
    return Object.fromEntries(SCENARIOS.map((s) => [s.key, project(invested, monthly, realRate(rates[s.key], inflation), years).map((d, i) => {
      const value = d.value + a[i].value, verse = Math.min(d.paid + a[i].paid, value), gains = value - verse, simple = Math.min(gains, Math.max(0, d.simple + a[i].simple));
      return { x: (age ?? 0) + d.year, value, verse, simple, compose: gains - simple };
    })])) as Record<ScenarioKey, { x: number; value: number; verse: number; simple: number; compose: number }[]>;
  }, [livrets, livretRate, invested, monthly, rates, inflation, years, age]);
  const rows = runs[scenario], three = rows.map((d, i) => ({ x: d.x, low: runs.low[i].value, mid: runs.mid[i].value, high: runs.high[i].value }));
  const last = rows[rows.length - 1], first = rows[0].x, step = years <= 10 ? 1 : years <= 20 ? 2 : 5;
  const ticks = rows.map((d) => d.x).filter((x) => x === first || x === last.x || (x % step === 0 && x - first >= step / 2 && last.x - x >= step / 2));
  const when = (x: number) => (x === first ? 'Aujourd’hui' : age !== undefined ? `À ${x} ans` : `Dans ${x} an${x > 1 ? 's' : ''}`);
  const end = leaveIn && age !== undefined ? `Au départ, à ${last.x} ans` : `Dans ${years} ans`;
  const axes = [
    <CartesianGrid key="g" stroke={colors.grid} vertical={false} />,
    <XAxis key="x" dataKey="x" type="number" domain={[first, last.x]} ticks={ticks} interval={0} tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(x) => (x === first ? 'Auj.' : `${x} ans`)} />,
    <YAxis key="y" tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickCount={5} tickFormatter={(v) => (v >= 1e6 ? `${fr(v / 1e6, 1)} M` : v === 0 ? '0' : `${Math.round(v / 1000)} k`)} />,
  ];
  const figure = 'font-display num mt-0.5 text-[20px] font-semibold leading-tight';
  return (
    <DashCard label="Ton épargne année par année">
      <DashTitle title="Ton épargne retraite, année par année" right={
        <div role="radiogroup" aria-label="Affichage" className="flex gap-0.5 rounded-lg bg-bg-hover p-0.5 text-[13px]">
          {VIEWS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={view === o.id} onClick={() => setView(o.id)}
              className={`rounded-md px-2 py-0.5 ${view === o.id ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{o.label}</button>
          ))}
        </div>} />
      {view === 'detail' ? (
        <div className="amount-boxes mt-3 grid grid-cols-4 gap-4">
          <div><div className="num text-[13px] text-ink-muted">{end}</div><div className={`${figure} text-ink`}>{eur0(last.value)}</div></div>
          {PARTS.map((s) => <div key={s.key}><div className="flex items-center gap-2 text-[13px] text-ink-muted"><span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${s.dot}`} />{s.label}<Help text={s.hint} /></div><div className={`${figure} ${s.text}`}>{eur0(last[s.key])}</div></div>)}
        </div>
      ) : (
        <div className="amount-boxes mt-3 grid grid-cols-4 gap-4">
          {SCENARIOS.map((s) => <div key={s.key}><div className="num flex items-center gap-2 text-[13px] text-ink-muted"><span className="h-1 w-3 shrink-0 rounded-full" style={{ background: s.color }} />{s.label}, {str(rates[s.key])}{'\u00a0'}%</div><div className={`${figure} text-ink`}>{eur0(runs[s.key][years].value)}</div></div>)}
          <div title={PARTS[0].hint}><div className="flex items-center gap-2 text-[13px] text-ink-muted"><span className="w-3 shrink-0 border-t-2 border-dashed border-ink-muted" />Mis de côté</div><div className={`${figure} text-ink`}>{eur0(last.verse)}</div></div>
        </div>
      )}
      <div className="mt-3 h-[210px] min-[1800px]:h-[300px] min-[1800px]:min-h-[300px] min-[1800px]:flex-1">
        <ResponsiveContainer width="100%" height="100%">
          {view === 'detail' ? (
            <AreaChart data={rows} margin={{ top: 6, right: 22, bottom: 0, left: 0 }}>
              {axes}
              <Tooltip content={chartTip({
                title: (l) => when(Number(l)), value: (v) => eur0(v), name: (k) => PARTS.find((s) => s.key === k)?.label ?? String(k),
                total: (r) => <span className="flex justify-between gap-3"><span className="text-ink-muted">Total</span><span className="font-medium">{eur0(PARTS.reduce((t, s) => t + (Number(r[s.key]) || 0), 0))}</span></span>,
              })} />
              <Area type="monotone" dataKey="verse" stackId="1" stroke="rgb(var(--cash))" fill="rgb(var(--cash))" fillOpacity={0.35} />
              <Area type="monotone" dataKey="simple" stackId="1" stroke="rgb(var(--gain))" fill="rgb(var(--gain))" fillOpacity={0.25} />
              <Area type="monotone" dataKey="compose" stackId="1" stroke="rgb(var(--gain))" strokeWidth={2} fill="rgb(var(--gain))" fillOpacity={0.6} />
            </AreaChart>
          ) : (
            <LineChart data={three.map((d, i) => ({ ...d, verse: rows[i].verse }))} margin={{ top: 6, right: 22, bottom: 0, left: 0 }}>
              {axes}
              <Tooltip content={chartTip({ title: (l) => when(Number(l)), value: (v) => eur0(v), name: (k) => SCENARIOS.find((s) => s.key === k)?.label ?? 'Mis de côté' })} />
              {SCENARIOS.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={s.key === scenario ? 3 : 2} dot={false} />)}
              <Line type="monotone" dataKey="verse" stroke={colors.muted} strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </DashCard>
  );
}
