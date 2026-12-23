import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { projectDividends } from '@/dividendProjection';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur0 } from '@/format';

const STEPS = [0, 50, 100, 200, 500];

/** MAQUETTE : « Combien tes dividendes peuvent te rapporter par mois ? » */
export default function DividendSimple({ state }: { state: AppState }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [monthly, setMonthly] = useState(100);
  const [open, setOpen] = useState(false);
  useEffect(() => { fetchDividendHistory(state).then(setResults).catch(() => setResults({} as DivResults)); }, [state]);
  const paying = useMemo(() => (results ? lineDividends(state, results).filter((l) => l.perShare12 > 0) : []), [state, results]);
  const start = new Date().getFullYear();
  const res = useMemo(() => projectDividends(paying, { saving: monthly * 12, sharePct: 100, divGrowth: 5, priceGrowth: 5, years: 30, reinvest: true }, start), [paying, monthly, start]);
  const perMonth = (r?: Record<string, number>) => (r ? Object.entries(r).filter(([k]) => k !== 'year').reduce((s, [, v]) => s + v, 0) / 12 : 0);
  const curve = [{ year: start, m: res.today / 12 }, ...res.rows.map((r) => ({ year: r.year, m: perMonth(r) }))];
  const at = (n: number) => curve.find((c) => c.year === start + n)!;
  return (
    <section aria-label="Tes dividendes plus tard" className={`${DASH_FRAME} col-span-full px-5 py-5 sm:px-6`}>
      <h2 className="text-[15px] font-semibold text-ink">Combien tes dividendes peuvent te rapporter par mois ?</h2>
      <p className="mt-1 text-[13px] text-ink-muted">Aujourd’hui, tes {paying.length} lignes qui versent un dividende te rapportent <b className="text-ink">{eur0(res.today / 12)} par mois</b> en moyenne.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className="text-ink">Si tu ajoutes chaque mois</span>
        <div className="flex gap-0.5 rounded-full bg-bg-hover p-[3px]" role="radiogroup" aria-label="Ajout par mois">
          {STEPS.map((v) => <button key={v} type="button" role="radio" aria-checked={monthly === v} onClick={() => setMonthly(v)}
            className={`num rounded-full px-3 py-1 ${monthly === v ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{v} €</button>)}
        </div>
        <span className="text-ink">dans ces lignes :</span>
      </div>
      <div className="mt-4 grid items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="grid grid-cols-3 gap-2.5">
          {[10, 20, 30].map((n) => (
            <div key={n} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-3 text-center">
              <div className="text-[12.5px] text-ink-muted">Dans {n} ans</div>
              <div className="font-display num mt-1 text-[22px] font-semibold text-gain">{eur0(at(n).m)}</div>
              <div className="text-[12px] text-ink-muted">par mois</div>
            </div>
          ))}
        </div>
        <div className="h-[150px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={curve} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11 }} ticks={[start, start + 10, start + 20, start + 30]} axisLine={false} tickLine={false} />
              <YAxis hide domain={[0, 'dataMax']} />
              <Area dataKey="m" type="monotone" stroke="#1f7a45" fill="#1f7a45" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
              {[10, 20, 30].map((n) => <ReferenceDot key={n} x={start + n} y={at(n).m} r={4} fill="#1f7a45" stroke="white" />)}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <button type="button" onClick={() => setOpen(!open)} className="mt-3 text-[13px] font-semibold text-brand hover:underline">{open ? 'Masquer les hypothèses' : 'Voir les hypothèses ›'}</button>
      {open && (
        <ul className="mt-2 list-disc pl-5 text-[13px] text-ink-muted">
          <li>Le dividende de chaque action monte de <b className="text-ink">5 % par an</b> et son cours de <b className="text-ink">5 % par an</b> (modifiable).</li>
          <li>Les dividendes reçus sont <b className="text-ink">réinvestis</b> dans la même ligne (modifiable).</li>
          <li>L’ajout du mois est réparti entre ces lignes selon leur poids. Les ETF qui ne versent rien ne comptent pas.</li>
          <li>Montants avant impôt, en euros de l’époque (sans tenir compte de l’inflation). Ce n’est pas une promesse.</li>
        </ul>
      )}
    </section>
  );
}
