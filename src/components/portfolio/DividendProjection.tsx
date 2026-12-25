import { useEffect, useMemo, useState } from 'react';
import { useLocalStorage } from '@/useLocalStorage';
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { projectDividends } from '@/dividendProjection';
import { assumptions, realRate } from '@/retirement';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { eur0 } from '@/format';

const STEPS = [0, 50, 100, 200, 500];
const HORIZONS = [10, 20, 30];
const num = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };
type Saved = { monthly: string; divGrowth: number; priceGrowth: number; reinvest: boolean };

/**
 * « Combien tes dividendes peuvent te rapporter par mois ? » in Investissements (all accounts): today's lines that
 * pay a dividend, what is added each month, and the result in 10, 20 and 30 years (per month, per year, what was
 * put in, what the lines are worth, the dividends received), with the detail per line and the hypotheses.
 */
export default function DividendProjection({ state }: { state: AppState }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [failed, setFailed] = useState(false);
  const [s, setS] = useLocalStorage<Saved>('projection-dividendes-v2', { monthly: '100', divGrowth: 5, priceGrowth: 5, reinvest: true });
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
  // In today's euros, as in Avenir: the rise of prices is taken off, and the money added follows it.
  const { inflation } = assumptions(state);
  const res = useMemo(() => projectDividends(paying, { saving: monthly * 12, sharePct: 100, divGrowth: realRate(s.divGrowth, inflation), priceGrowth: realRate(s.priceGrowth, inflation), years: 30, reinvest: s.reinvest }, start), [paying, monthly, inflation, s.divGrowth, s.priceGrowth, s.reinvest, start]);
  const yearTotal = (r?: Record<string, number>) => (r ? Object.entries(r).filter(([k]) => k !== 'year').reduce((s, [, v]) => s + v, 0) : 0);
  const today = res.today;
  const value0 = paying.reduce((s, l) => s + l.qty * l.price, 0);
  const curve = [{ year: start, an: today, mois: today / 12, valeur: value0, verse: 0, recu: 0 },
    ...res.rows.map((r, i) => ({ year: r.year as number, an: yearTotal(r), mois: yearTotal(r) / 12, valeur: res.byYear[i].value, verse: res.byYear[i].invested, recu: res.byYear[i].cumulative }))];
  const at = (n: number) => curve[n];
  const lineAt = (key: string, n: number) => (n === 0 ? undefined : res.rows[n - 1]?.[key]);

  const title = <h2 className="text-[15px] font-semibold text-ink">Combien tes dividendes peuvent te rapporter par mois ?</h2>;
  const frame = `${DASH_FRAME} col-span-full px-5 py-5 sm:px-6`;
  if (failed || !results || !paying.length) return (
    <section aria-label="Projection des dividendes" className={frame}>
      {title}
      <p className="mt-1 text-[13px] text-ink-muted">{failed ? 'L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). Réessaie plus tard.'
        : !results ? 'Lecture des dividendes…' : 'Aucune de tes lignes ne verse de dividende pour l’instant (les ETF capitalisants réinvestissent eux-mêmes) : rien à projeter.'}</p>
    </section>
  );
  const slider = (k: 'divGrowth' | 'priceGrowth', label: string, title2: string) => (
    <label className="block" title={title2}>
      <div className="flex justify-between text-[13px]"><span className="text-ink">{label}</span><span className="num font-semibold text-brand">{s[k]}{'\u00a0'}% par an</span></div>
      <input type="range" min={0} max={15} step={1} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} className="mt-1 w-full accent-[rgb(var(--brand))]" aria-label={label} />
    </label>
  );

  return (
    <section aria-label="Projection des dividendes" className={frame}>
      {title}
      <p className="num mt-1 text-[13px] text-ink-muted">
        Aujourd’hui, tes {paying.length} lignes qui versent un dividende ({eur0(value0)}) te rapportent <b className="text-ink">{eur0(today)} par an</b>, soit <b className="text-ink">{eur0(today / 12)} par mois</b> en moyenne.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className="text-ink">Si tu ajoutes chaque mois</span>
        <label className="num flex items-center gap-1 rounded-xl border-[1.5px] border-line bg-bg-card px-2.5 py-1 focus-within:border-brand">
          <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" aria-label="Montant ajouté chaque mois" className="w-16 bg-transparent text-right font-semibold text-ink outline-none" />
          <span className="text-ink-muted">€</span>
        </label>
        <div className="flex gap-1">
          {STEPS.map((v) => <button key={v} type="button" onClick={() => setText(String(v))}
            className={`num rounded-full border px-2.5 py-0.5 text-[12.5px] ${monthly === v ? 'border-brand bg-brand/10 font-semibold text-ink' : 'border-line text-ink-muted hover:text-ink'}`}>{v} €</button>)}
        </div>
        <span className="text-ink">réparti dans ces lignes :</span>
      </div>

      <div className="mt-4 grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-3 gap-2.5">
          {HORIZONS.map((n) => {
            const c = at(n);
            return (
              <div key={n} className="num rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-3">
                <div className="text-[12.5px] text-ink-muted">Dans {n} ans ({start + n})</div>
                <div className="font-display mt-1 text-[22px] font-semibold text-gain">{eur0(c.mois)}<span className="text-[13px] font-normal text-ink-muted"> /mois</span></div>
                <div className="text-[12.5px] text-ink">{eur0(c.an)} par an</div>
                <div className="mt-2 border-t border-line-soft pt-2 text-[12px] leading-5 text-ink-muted">
                  <div className="flex justify-between gap-2 whitespace-nowrap" title="Ce que tu auras ajouté d’ici là (ton montant par mois)"><span>Versé en plus</span><b className="font-semibold text-ink">{eur0(c.verse)}</b></div>
                  <div className="flex justify-between gap-2 whitespace-nowrap" title="Ce que vaudront ces lignes, avec la hausse des cours et les dividendes réinvestis"><span>Valeur des lignes</span><b className="font-semibold text-ink">{eur0(c.valeur)}</b></div>
                  <div className="flex justify-between gap-2 whitespace-nowrap" title="Tous les dividendes touchés d’ici là"><span>Dividendes reçus</span><b className="font-semibold text-ink">{eur0(c.recu)}</b></div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex min-h-[190px] flex-col">
          <div className="min-h-0 flex-1"><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={curve} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11 }} ticks={[start, start + 10, start + 20, start + 30]} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11 }} width={58} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${eur0(v)}`} />
              <Tooltip cursor={{ stroke: '#1f7a45', strokeDasharray: '3 3' }} content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as (typeof curve)[number] | undefined;
                if (!p) return null;
                return (
                  <div className="num rounded-lg border border-line bg-bg-card px-3 py-2 text-[12.5px] shadow">
                    <div className="font-semibold text-ink">{p.year}</div>
                    <div className="text-gain">{eur0(p.mois)} par mois · {eur0(p.an)} par an</div>
                    <div className="text-ink-muted">Versé en plus {eur0(p.verse)} · valeur des lignes {eur0(p.valeur)}</div>
                  </div>
                );
              }} />
              <Area dataKey="mois" name="Par mois" type="monotone" stroke="#1f7a45" fill="#1f7a45" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
              {HORIZONS.map((n) => <ReferenceDot key={n} x={start + n} y={at(n).mois} r={4} fill="#1f7a45" stroke="white" />)}
            </AreaChart>
          </ResponsiveContainer></div>
          <p className="mt-1 text-center text-[11.5px] text-ink-muted">Dividendes par mois, en euros d’aujourd’hui · passe la souris sur une année pour le détail</p>
        </div>
      </div>

      <div className="mt-4 flex gap-4 border-t border-line-soft pt-3 text-[13px]">
        <button type="button" onClick={() => setOpen(open === 'titres' ? '' : 'titres')} className="font-semibold text-brand hover:underline">{open === 'titres' ? 'Masquer le détail par titre' : 'Détail par titre ›'}</button>
        <button type="button" onClick={() => setOpen(open === 'hypotheses' ? '' : 'hypotheses')} className="font-semibold text-brand hover:underline">{open === 'hypotheses' ? 'Masquer les hypothèses' : `Hypothèses : dividende +${s.divGrowth}\u00a0%/an, cours +${s.priceGrowth}\u00a0%/an, dividendes ${s.reinvest ? 'réinvestis' : 'non réinvestis'} ›`}</button>
      </div>
      {open === 'titres' && (
        <table className="num mt-2 w-full text-[13px]">
          <thead><tr className="text-left text-[12px] text-ink-muted"><th className="py-1.5 font-normal">Titre</th><th className="py-1.5 text-right font-normal">Aujourd’hui</th>{HORIZONS.map((n) => <th key={n} className="py-1.5 text-right font-normal">Dans {n} ans</th>)}</tr></thead>
          <tbody>
            {res.perLine.map((l) => (
              <tr key={l.key} className="border-t border-line-soft">
                <td className="py-1.5 text-ink">{l.name}</td>
                <td className="py-1.5 text-right text-ink">{eur0(l.today)} /an</td>
                {HORIZONS.map((n) => <td key={n} className="py-1.5 text-right text-ink">{eur0(lineAt(l.key, n) ?? 0)} /an</td>)}
              </tr>
            ))}
            <tr className="border-t-[1.5px] border-line font-semibold"><td className="py-1.5 text-ink">Total</td><td className="py-1.5 text-right">{eur0(today)} /an</td>{HORIZONS.map((n) => <td key={n} className="py-1.5 text-right text-gain">{eur0(at(n).an)} /an</td>)}</tr>
          </tbody>
        </table>
      )}
      {open === 'hypotheses' && (
        <div className="mt-2">
          <div className="grid gap-4 sm:grid-cols-3">
            {slider('divGrowth', 'Hausse du dividende', 'Hausse du dividende par action chaque année (hypothèse)')}
            {slider('priceGrowth', 'Hausse du cours', 'Hausse du cours chaque année (hypothèse) : un cours plus haut achète moins d’actions')}
            <div className="flex items-end"><button type="button" onClick={() => setS({ ...s, reinvest: !s.reinvest })} role="switch" aria-checked={s.reinvest}
              className={`w-full rounded-xl border-[1.5px] px-3 py-2 text-[13px] ${s.reinvest ? 'border-line-strong bg-bg-hover font-semibold text-ink' : 'border-line text-ink-muted'}`}
              title="Réinvestir : les dividendes (nets d’impôt hors PEA) rachètent des actions de la même ligne">Réinvestir les dividendes : {s.reinvest ? 'oui' : 'non'}</button></div>
          </div>
          <ul className="mt-3 list-disc pl-5 text-[13px] text-ink-muted">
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
