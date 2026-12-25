import { useEffect, useMemo, useState } from 'react';
import { useLocalStorage } from '@/useLocalStorage';
import { Area, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { projectDividends } from '@/dividendProjection';
import { ageNow, assumptions, realRate, SCENARIOS, type ScenarioKey } from '@/retirement';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur0, fr, niceTicks } from '@/format';

/** The furthest year that can be asked: beyond, the hypotheses no longer mean much. */
const FAR = 40;
const num = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };
type Saved = { monthly: string; reinvest: boolean; years?: number };
type Point = { year: number; band: [number, number] } & Record<ScenarioKey, number>;

/**
 * « Combien tes dividendes peuvent te rapporter par mois ? » in Investissements (all accounts): today's lines that
 * pay a dividend, what is added each month and for how many years, and what they would then pay per month,
 * with the detail per line and the hypotheses.
 */
export default function DividendProjection({ state }: { state: AppState }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [failed, setFailed] = useState(false);
  const [s, setS] = useLocalStorage<Saved>('projection-dividendes-v2', { monthly: '100', reinvest: true });
  const text = s.monthly;
  const setText = (monthly: string) => setS({ ...s, monthly });
  const [open, setOpen] = useState<'' | 'titres' | 'hypotheses'>('');
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => live && setResults(r)).catch(() => live && setFailed(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length]);
  const paying = useMemo(() => (results ? lineDividends(state, results).filter((l) => l.perShare12 > 0) : []), [state, results]);
  const monthly = num(text);
  const start = new Date().getFullYear();
  // Three yearly returns, the same as in Avenir, in today's euros. What a line earns in a year is its dividend plus the rise of
  // its price: so the price rises by the return less today's dividend yield, and the dividend rises like the price.
  const { rates, inflation } = assumptions(state);
  const value0 = paying.reduce((v, l) => v + l.qty * l.price, 0), today = paying.reduce((v, l) => v + l.qty * l.perShare12, 0);
  const yieldPct = value0 > 0 ? (today / value0) * 100 : 0;
  const run = (k: ScenarioKey) => { const growth = realRate(rates[k] - yieldPct, inflation); return projectDividends(paying, { saving: monthly * 12, sharePct: 100, divGrowth: growth, priceGrowth: growth, years: FAR, reinvest: s.reinvest }, start); };
  const res = useMemo(() => ({ low: run('low'), mid: run('mid'), high: run('high') }), [paying, monthly, inflation, rates.low, rates.mid, rates.high, s.reinvest, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const yearTotal = (r: Record<string, number>) => Object.entries(r).filter(([k]) => k !== 'year').reduce((v, [, x]) => v + x, 0);
  const curve: Point[] = Array.from({ length: FAR + 1 }, (_, n) => {
    const at = (k: ScenarioKey) => (n === 0 ? today : yearTotal(res[k].rows[n - 1])) / 12, low = at('low'), high = at('high');
    return { year: start + n, low, mid: at('mid'), high, band: [low, high] };
  });
  const years = Math.min(FAR, Math.max(1, Math.round(s.years ?? 20))), end = curve[years];
  // The age is the one typed in Avenir: nothing is asked twice.
  const age = ageNow(state.retirement, start);
  const lineAt = (key: string, n: number) => (n === 0 ? undefined : res.mid.rows[n - 1]?.[key]);

  const title = <h2 className="text-[15px] font-semibold text-ink">Combien tes dividendes peuvent te rapporter par mois ?</h2>;
  const frame = `${DASH_FRAME} col-span-full px-5 py-5 sm:px-6`;
  if (failed || !results || !paying.length) return (
    <section aria-label="Projection des dividendes" className={frame}>
      {title}
      <p className="mt-1 text-[13px] text-ink-muted">{failed ? 'L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). Réessaie plus tard.'
        : !results ? 'Lecture des dividendes…' : 'Aucune de tes lignes ne verse de dividende pour l’instant (les ETF capitalisants réinvestissent eux-mêmes) : rien à projeter.'}</p>
    </section>
  );
  const shown = [...SCENARIOS].reverse();

  return (
    <section aria-label="Projection des dividendes" className={frame}>
      {title}
      <p className="num mt-1 text-[13px] text-ink-muted">
        Aujourd’hui, tes {paying.length} lignes qui versent un dividende ({eur0(value0)}) te rapportent <b className="text-ink">{eur0(today)} par an</b>, soit <b className="text-ink">{eur0(today / 12)} par mois</b> en moyenne.
      </p>
      <div className="mt-4 grid items-stretch gap-x-10 gap-y-5 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <label className="flex items-center justify-between gap-3 text-[13.5px] text-ink">Si tu ajoutes chaque mois
            <span className="num flex items-center gap-1 rounded-xl border-[1.5px] border-line bg-bg-card px-2.5 py-1 focus-within:border-brand">
              <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" aria-label="Montant ajouté chaque mois" className="w-16 bg-transparent text-right font-semibold text-ink outline-none" />
              <span className="text-ink-muted">€</span>
            </span>
          </label>
          <label className="block text-[13.5px] text-ink">
            <span className="flex items-baseline justify-between gap-3">Pendant <b className="num font-semibold">{years} an{years > 1 ? 's' : ''}{age !== undefined && <span className="font-normal text-ink-muted"> · tu auras {age + years} ans</span>}</b></span>
            <input type="range" min={1} max={FAR} value={years} onChange={(e) => setS({ ...s, years: Number(e.target.value) })} aria-label="Nombre d’années" className="mt-2 w-full accent-[rgb(var(--brand))]" />
          </label>
          <div className="num rounded-xl bg-bg-hover/60 px-4 py-3.5">
            <div className="text-[13px] text-ink-muted">En {start + years}, tes dividendes te rapporteraient</div>
            <ul className="mt-2 space-y-1.5">
              {shown.map((c) => (
                <li key={c.key} className="flex items-baseline justify-between gap-3" title={`Si tes titres gagnent ${fr(rates[c.key], 1)}\u00a0% par an, dividendes compris`}>
                  <span className="flex items-baseline gap-2 text-[13.5px] text-ink"><span className="h-2.5 w-2.5 shrink-0 self-center rounded-full" style={{ background: c.color }} />{c.label} <span className="text-[12.5px] text-ink-muted">{fr(rates[c.key], rates[c.key] % 1 ? 1 : 0)}&nbsp;% par an</span></span>
                  <b className={`font-display whitespace-nowrap font-semibold text-ink ${c.key === 'mid' ? 'text-[24px] leading-7' : 'text-[17px]'}`}>{eur0(end[c.key])}</b>
                </li>
              ))}
            </ul>
            <div className="mt-2.5 border-t-[1.5px] border-line pt-2 text-[12.5px] text-ink-muted">par mois, en ayant ajouté <b className="whitespace-nowrap font-semibold text-ink">{eur0(monthly * 12 * years)}</b></div>
          </div>
        </div>
        <div className="flex min-h-[250px] flex-col">
          <div className="min-h-0 flex-1"><ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={curve.slice(0, years + 1)} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
              <XAxis dataKey="year" type="number" domain={[start, start + years]} tick={{ fontSize: 12 }} ticks={niceTicks(0, years, 5).filter((v) => v <= years && Number.isInteger(v)).map((v) => start + v)} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12 }} width={62} axisLine={false} tickLine={false} tickFormatter={(v: number) => eur0(v)} />
              <Tooltip cursor={{ stroke: 'rgb(var(--gain))', strokeDasharray: '3 3' }} content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as Point | undefined;
                if (!p) return null;
                return (
                  <div className="num rounded-lg border border-line bg-bg-card px-3 py-2 text-[12.5px] shadow">
                    <div className="font-semibold text-ink">{p.year}{age !== undefined && <span className="font-normal text-ink-muted"> · {age + p.year - start} ans</span>}</div>
                    {shown.map((c) => <div key={c.key} className="flex justify-between gap-4"><span style={{ color: c.color }}>{c.label}</span><span className="text-ink">{eur0(p[c.key])} par mois</span></div>)}
                  </div>
                );
              }} />
              <Area dataKey="band" type="monotone" stroke="none" fill="rgb(var(--brand))" fillOpacity={0.08} activeDot={false} isAnimationActive={false} />
              {SCENARIOS.map((c) => <Line key={c.key} dataKey={c.key} type="monotone" stroke={c.color} strokeWidth={c.key === 'mid' ? 2.6 : 1.8} dot={false} isAnimationActive={false} />)}
              {SCENARIOS.map((c) => <ReferenceDot key={c.key} x={start + years} y={end[c.key]} r={c.key === 'mid' ? 5 : 4} fill={c.color} stroke="white" strokeWidth={2} />)}
            </ComposedChart>
          </ResponsiveContainer></div>
          <p className="mt-1 text-center text-[12px] text-ink-muted">Dividendes par mois, en euros d’aujourd’hui</p>
        </div>
      </div>

      <div className="mt-4 flex gap-4 border-t border-line-soft pt-3 text-[13px]">
        <button type="button" onClick={() => setOpen(open === 'titres' ? '' : 'titres')} className="font-semibold text-brand hover:underline">{open === 'titres' ? 'Masquer le détail par titre' : 'Détail par titre ›'}</button>
        <button type="button" onClick={() => setOpen(open === 'hypotheses' ? '' : 'hypotheses')} className="font-semibold text-brand hover:underline">{open === 'hypotheses' ? 'Masquer les hypothèses' : 'Ce sont des hypothèses : voir comment c’est calculé ›'}</button>
      </div>
      {open === 'titres' && (
        <table className="num mt-2 w-full text-[13px]">
          <thead><tr className="text-left text-[12px] text-ink-muted"><th className="py-1.5 font-normal">Titre</th><th className="py-1.5 text-right font-normal">Aujourd’hui</th><th className="py-1.5 text-right font-normal">En {start + years}</th></tr></thead>
          <tbody>
            {res.mid.perLine.map((l) => (
              <tr key={l.key} className="border-t border-line-soft">
                <td className="py-1.5 text-ink">{l.name}</td>
                <td className="py-1.5 text-right text-ink">{eur0(l.today)} /an</td>
                <td className="py-1.5 text-right text-ink">{eur0(lineAt(l.key, years) ?? 0)} /an</td>
              </tr>
            ))}
            <tr className="border-t-[1.5px] border-line font-semibold"><td className="py-1.5 text-ink">Total</td><td className="py-1.5 text-right">{eur0(today)} /an</td><td className="py-1.5 text-right text-gain">{eur0(end.mid * 12)} /an</td></tr>
          </tbody>
        </table>
      )}
      {open === 'hypotheses' && (
        <div className="mt-2">
          <button type="button" onClick={() => setS({ ...s, reinvest: !s.reinvest })} role="switch" aria-checked={s.reinvest}
            className={`rounded-xl border-[1.5px] px-3 py-2 text-[13px] ${s.reinvest ? 'border-line-strong bg-bg-hover font-semibold text-ink' : 'border-line text-ink-muted'}`}
            title="Réinvestir : les dividendes (nets d’impôt hors PEA) rachètent des actions de la même ligne">Réinvestir les dividendes : {s.reinvest ? 'oui' : 'non'}</button>
          <ul className="mt-3 list-disc pl-5 text-[13px] text-ink-muted">
            <li>Les trois rendements sont ceux de la page Avenir, où tu peux les changer. Ils comptent la hausse du cours et les dividendes.</li>
            <li>Tes titres versent {fr(yieldPct, 1)}{'\u00a0'}% par an aujourd’hui : le reste du rendement est la hausse du cours, et le dividende monte comme lui.</li>
            <li>L’ajout du mois est réparti entre ces lignes selon leur poids. Les ETF qui ne versent rien ne comptent pas.</li>
            <li>Montants avant impôt (sauf les dividendes réinvestis hors PEA, nets de flat tax).</li>
            <li>En euros d’aujourd’hui : la hausse des prix ({String(inflation).replace('.', ',')}{'\u00a0'}% par an, réglable dans Avenir) est retirée, et ton ajout du mois la suit.</li>
            <li>Un dividende peut baisser ou être supprimé : c’est une simulation, pas une promesse.</li>
          </ul>
        </div>
      )}
    </section>
  );
}
