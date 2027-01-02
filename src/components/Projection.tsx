import { chartTip } from '@/components/ChartTip';
import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { assumptions, realRate, savingsSplit, SCENARIOS, withRate } from '@/retirement';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { useLocalStorage } from '@/useLocalStorage';
import ProjectionScenarios from '@/components/ProjectionScenarios';

/**
 * What the savings could become: start amount + monthly payments, at a yearly return the user picks.
 * `value` reinvests the gains every month (compound interest). `simple` is what the money paid in
 * would earn without reinvesting them (rate / 12 per month on the amount paid); the rest of the
 * gains, value − paid − simple, is the interest earned on interest.
 */
export function project(start: number, monthly: number, ratePct: number, years: number) {
  const rm = Math.pow(1 + ratePct / 100, 1 / 12) - 1;
  const out: { year: number; paid: number; value: number; simple: number }[] = [{ year: 0, paid: start, value: start, simple: 0 }];
  let v = start, paid = start, simple = 0;
  for (let m = 1; m <= years * 12; m++) {
    simple += (paid * ratePct) / 100 / 12;
    v = v * (1 + rm) + monthly;
    paid += monthly;
    if (m % 12 === 0) out.push({ year: m / 12, paid, value: v, simple });
  }
  return out;
}

export type Split = ReturnType<typeof savingsSplit>;
/** The savings accounts at their own rate and the rest at `ratePct`, both less the rise in prices, added year by year. */
export function projectSplit(p: Split, ratePct: number, inflation: number, years: number) {
  const a = project(p.livrets, p.livretMonthly, realRate(p.livretRate, inflation), years);
  return project(p.invested, p.monthly, realRate(ratePct, inflation), years).map((d, i) => ({ year: d.year, paid: d.paid + a[i].paid, value: d.value + a[i].value, simple: d.simple + a[i].simple }));
}

const plain = (v: number) => String(+v.toFixed(2)).replace('.', ',');
const num = (s: string) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

const clean = (v: string) => Math.min(15, Math.max(0, num(v)));

/** The return and the rise in prices are those of the Retraite tab, and the amounts are in euros of today, as there. */
export default function Projection({ state, set, title = 'Projection' }: { title?: string; state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const now = new Date().getMonth(), own = useMemo(() => savingsSplit(state, now), [state, now]), startDefault = own.livrets + own.invested, monthlyDefault = own.livretMonthly + own.monthly;
  const colors = useChartColors();
  const [saved, setSaved] = useLocalStorage<{ start?: string; monthly?: string; rate: string; years: number; mode?: 'one' | 'three'; rates?: { low: string; mid: string; high: string }; age?: string; target?: string }>('projection-v1', { rate: '3', years: 20 });
  const [edit, setEdit] = useState(false);
  const start = saved.start !== undefined ? num(saved.start) : startDefault;
  const monthly = saved.monthly !== undefined ? num(saved.monthly) : monthlyDefault;
  const { rate, rates, inflation } = assumptions(state);
  // An amount typed here names no account: it earns the return of the placements.
  const typedStart = saved.start !== undefined, typedMonthly = saved.monthly !== undefined;
  const parts = useMemo<Split>(() => ({ ...own, ...(typedStart && { livrets: 0, invested: start }), ...(typedMonthly && { livretMonthly: 0, monthly }) }), [own, typedStart, typedMonthly, start, monthly]);
  const onLivrets = parts.livrets > 0 || parts.livretMonthly > 0;
  const [typed, setTyped] = useState<{ rate?: string; inflation?: string }>({});
  const assume = (k: 'rate' | 'rateLow' | 'rateHigh' | 'inflation', v: string) => {
    if (k === 'rate' || k === 'inflation') setTyped((t) => ({ ...t, [k]: v }));
    const n = v.trim() === '' ? undefined : clean(v);
    set((s) => ({ ...s, retirement: k === 'inflation' ? { ...s.retirement, inflation: n } : withRate(s.retirement, { [k]: n }) }));
  };
  // The returns chosen here before 1.9.20, when this card had its own, become the shared ones (those of Retraite first).
  useEffect(() => {
    const three = saved.rates;
    if (saved.rate === '3' && !three) return;
    const old = { rate: saved.mode === 'three' && three ? clean(three.mid) : saved.rate !== '3' ? clean(saved.rate) : undefined, ...(three && { rateLow: clean(three.low), rateHigh: clean(three.high) }) };
    if (state.retirement?.rate === undefined) set((s) => ({ ...s, retirement: { ...s.retirement, ...old } }));
    setSaved({ ...saved, rate: '3', rates: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const three = saved.mode === 'three';
  // With an age, the horizon can be "until 60": the years left are worked out from it.
  const age = saved.age && num(saved.age) > 0 && num(saved.age) < 100 ? Math.round(num(saved.age)) : null;
  const target = age !== null && saved.target && num(saved.target) > age ? Math.min(100, Math.round(num(saved.target))) : null;
  const years = target !== null && age !== null ? target - age : saved.years;
  const data = useMemo(() => projectSplit(parts, rate, inflation, years), [parts, rate, inflation, years]);
  const last = data[data.length - 1];
  const split = (d: (typeof data)[number]) => {
    const gains = Math.max(0, d.value - d.paid);
    const simple = Math.min(gains, Math.max(0, d.simple));
    return { simple, compound: gains - simple };
  };
  const rows = data.map((d) => ({ an: age !== null ? `${age + d.year} ans` : d.year === 0 ? 'Auj.' : `${d.year} an${d.year > 1 ? 's' : ''}`, verse: Math.round(Math.min(d.paid, d.value)), interets: Math.round(split(d).simple), composes: Math.round(split(d).compound) }));
  const lastSplit = split(last);
  const field = (label: string, value: string, unit: string, onChange: (v: string) => void) => (
    <label className="block"><span className="mb-1 block text-xs text-ink-muted">{label}</span>
      <div className="relative"><input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="input-base num w-full pr-10 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">{unit}</span></div></label>
  );
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <div role="radiogroup" aria-label="Affichage" className="flex gap-1 rounded-md bg-bg-hover p-0.5 text-[12.5px]">
          {([['one', 'Un taux'], ['three', '3 scénarios']] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={(saved.mode ?? 'one') === k} onClick={() => setSaved({ ...saved, mode: k })} title={k === 'three' ? 'Comparer un scénario prudent, moyen et favorable' : 'Un seul rendement, avec le détail des intérêts'}
              className={`rounded px-2 py-0.5 ${(saved.mode ?? 'one') === k ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Horizon" className="flex gap-1 text-[13px]">
          {[10, 20, 30].map((y) => (
            <button key={y} role="radio" aria-checked={target === null && saved.years === y} onClick={() => setSaved({ ...saved, years: y, target: undefined })}
              className={`rounded-md px-2 py-0.5 ${target === null && saved.years === y ? 'bg-bg-hover font-medium text-ink' : 'text-ink-muted hover:text-ink'}`}>{y} ans</button>
          ))}
        </div>
      </div>
      <p className="num mt-1 text-[13px] text-ink-muted">
        {eur0(start)} aujourd’hui + {eur0(monthly)} par mois{three ? '' : `, à ${plain(rate)}\u00a0% par an`}{onLivrets ? `, tes livrets à ${fr(parts.livretRate, 1)}\u00a0%` : ''}{`, inflation\u00a0: ${plain(inflation)}\u00a0% par an`}{target !== null ? `, jusqu’à ${target} ans (${years} ans)` : ''}{' '}
        <button onClick={() => setEdit((v) => !v)} className="font-medium text-brand hover:underline">{edit ? 'fermer' : 'modifier'}</button>
      </p>
      {edit && (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {field('Départ', saved.start ?? String(Math.round(startDefault)), '€', (v) => setSaved({ ...saved, start: v }))}
          {field('Par mois', saved.monthly ?? String(Math.round(monthlyDefault)), '€', (v) => setSaved({ ...saved, monthly: v }))}
          {three ? <span /> : field('Rendement / an', typed.rate ?? plain(rate), '%', (v) => assume('rate', v))}
          {field('Inflation / an', typed.inflation ?? plain(inflation), '%', (v) => assume('inflation', v))}
          <label className="block" title="Facultatif : pour lire la courbe en âges et choisir un âge cible"><span className="mb-1 block text-xs text-ink-muted">Ton âge (facultatif)</span>
            <input inputMode="numeric" value={saved.age ?? ''} onChange={(e) => setSaved({ ...saved, age: e.target.value.replace(/\D/g, '').slice(0, 2) })} placeholder="—" className="input-base num w-full text-right" /></label>
          <label className="block" title="L’horizon va jusqu’à cet âge"><span className="mb-1 block text-xs text-ink-muted">Jusqu’à quel âge</span>
            <input inputMode="numeric" disabled={age === null} value={saved.target ?? ''} onChange={(e) => setSaved({ ...saved, target: e.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder={age === null ? 'âge d’abord' : '60'} className="input-base num w-full text-right disabled:opacity-50" /></label>
          <p className="col-span-3 text-xs text-ink-muted">Le rendement moyen et l’inflation sont ceux de l’onglet Retraite d’Avenir.</p>
          {(saved.start !== undefined || saved.monthly !== undefined) && (
            <button onClick={() => setSaved({ ...saved, start: undefined, monthly: undefined })} className="col-span-3 text-left text-xs font-medium text-brand hover:underline">Reprendre mes chiffres actuels (comptes et budget)</button>
          )}
        </div>
      )}
      {three ? (
        <ProjectionScenarios parts={parts} years={years} age={age} inflation={inflation}
          rates={rates} setRate={(k, v) => assume(SCENARIOS.find((s) => s.key === k)!.field, v)} />
      ) : (<>
      <div className="num mt-3 flex flex-wrap gap-x-6 gap-y-1">
        <div><div className="text-xs text-ink-muted">{target !== null ? `À ${target} ans` : `Dans ${years} ans`}</div><div className="font-display text-[22px] font-semibold text-ink">{eur0(last.value)}</div></div>
        <div><div className="text-xs text-ink-muted">dont versé</div><div className="text-[15px] text-ink">{eur0(last.paid)}</div></div>
        <div><div className="text-xs text-ink-muted">dont intérêts</div><div className="text-[15px] text-gain">{eur0(lastSplit.simple)}</div></div>
        <div><div className="text-xs text-ink-muted">dont intérêts composés</div><div className="text-[15px] font-medium text-gain">{eur0(lastSplit.compound)}</div></div>
      </div>
      <div className="mt-2 h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 22, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.grid} vertical={false} />
            <XAxis dataKey="an" tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false}
              // One label a year on 10 years, then every 2 or 5 years: they never overlap.
              ticks={rows.filter((_, i) => i % (years <= 10 ? 1 : years <= 20 ? 2 : 5) === 0).map((r) => r.an)} interval={0} />
            <YAxis tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => (v >= 1e6 ? `${fr(v / 1e6, 1)} M` : `${Math.round(v / 1000)} k`)} />
            <Tooltip content={chartTip({
              title: (l) => (l === 'Auj.' ? 'Aujourd’hui' : age !== null ? `À ${String(l)}` : `Dans ${String(l)}`),
              value: (v) => eur0(v),
              name: (k) => (k === 'verse' ? 'Versé' : k === 'interets' ? 'Intérêts' : 'Intérêts composés'),
              total: (r) => <span className="flex justify-between gap-3"><span className="text-ink-muted">Total</span><span className="font-medium">{eur0(['verse', 'interets', 'composes'].reduce((s, k) => s + (Number(r[k]) || 0), 0))}</span></span>,
            })} />
            <Area type="monotone" dataKey="verse" stackId="1" stroke="rgb(var(--cash))" fill="rgb(var(--cash))" fillOpacity={0.35} />
            <Area type="monotone" dataKey="interets" stackId="1" stroke="rgb(var(--gain))" fill="rgb(var(--gain))" fillOpacity={0.25} />
            <Area type="monotone" dataKey="composes" stackId="1" stroke="rgb(var(--gain))" fill="rgb(var(--gain))" fillOpacity={0.6} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-cash/40" />Versé</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-gain/25" />Intérêts sur ce que tu as versé</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-gain/60" />Intérêts composés : les intérêts que rapportent tes intérêts</span>
      </div>
      </>)}
      <p className="mt-1 text-xs text-ink-muted">En euros d’aujourd’hui : l’inflation est retirée, et tes versements la suivent. Rendement constant, avant impôts : les marchés ne montent pas en ligne droite. Ce sont des hypothèses, à régler toi-même.</p>
    </div>
  );
}
