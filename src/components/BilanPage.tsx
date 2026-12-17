import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import type { AppState } from '@/types';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import BilanInvest from '@/components/BilanInvest';
import { at, investGain } from '@/netWorthPeriod';
import { computeBilan } from '@/bilan';
import { eur0, fr } from '@/format';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number | null) => (v === null ? 'text-ink' : v > 0.5 ? 'text-gain' : v < -0.5 ? 'text-accent-red' : 'text-ink');

/** Bilan of a month or of the year: net worth, money put aside, markets, budget. Printable as a PDF. */
export default function BilanPage({ state, year: currentYear, years = [currentYear], stateFor }: { state: AppState; year: number; years?: number[]; stateFor?: (y: number) => AppState | undefined }) {
  // A past year: dated entries (orders, deposits, dividends) come from today's data, the budget from that year's.
  const [year, setYear] = useState(currentYear);
  const view = useMemo(() => {
    const past = year !== currentYear ? stateFor?.(year) : undefined;
    return past ? { ...state, budgetMonths: past.budgetMonths, incomeSources: past.incomeSources, budgetExpenses: past.budgetExpenses, budgetSavings: past.budgetSavings } : state;
  }, [state, year, currentYear, stateFor]);
  const snaps = useNetWorthSnapshots();
  const pf = usePortfolioSnapshots();
  const cc = useChartColors();
  const today = new Date();
  const [mode, setMode] = useState<'month' | 'year'>('month');
  // While printing, the chart takes the page's width (a responsive chart keeps the screen's).
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const on = () => setPrinting(true), off = () => setPrinting(false);
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); };
  }, []);
  const [month, setMonth] = useState(year === today.getFullYear() ? today.getMonth() : 11);
  const b = useMemo(() => computeBilan(view, snaps, year, mode === 'month' ? month : null, today, pf), [view, snaps, pf, year, mode, month]); // eslint-disable-line react-hooks/exhaustive-deps
  // The month before, to compare (December of the year before for January).
  const prevYm = month === 0 ? { y: year - 1, m: 11 } : { y: year, m: month - 1 };
  const prev = useMemo(() => {
    if (mode !== 'month') return null;
    const base = prevYm.y === currentYear ? state : (stateFor?.(prevYm.y) ?? state);
    const p = computeBilan(base, snaps, prevYm.y, prevYm.m, today, pf);
    return p.change === null ? null : p;
  }, [state, snaps, pf, mode, prevYm.y, prevYm.m, currentYear, stateFor]); // eslint-disable-line react-hooks/exhaustive-deps
  const vsPrev = (now: number | null, before: number | null | undefined) => (prev && now !== null && before !== null && before !== undefined
    ? `en ${MONTHS[prevYm.m]} : ${signed(before)}` : null);
  const title = mode === 'month' ? `${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)} ${year}` : `Année ${year}`;
  const lastMonth = year === today.getFullYear() ? today.getMonth() : 11;
  const card = 'rounded-xl border border-line bg-bg-card';
  const period = mode === 'month' ? 'sur le mois' : 'sur l’année';

  return (
    <div className="bilan-print space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-ink">Bilan</h1>
          <div role="group" aria-label="Période du bilan" className="no-print flex rounded-lg bg-bg-hover p-0.5 text-xs">
            {(['month', 'year'] as const).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1 transition ${mode === m ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{m === 'month' ? 'Mois' : 'Année'}</button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {mode === 'month' && <button aria-label="Mois précédent" disabled={month === 0} onClick={() => setMonth(month - 1)} className="no-print rounded-md p-1 text-ink-muted hover:bg-bg-hover disabled:opacity-30"><ChevronLeft size={16} /></button>}
            <span className="text-[15px] font-semibold text-ink">{title}</span>
            {years.length > 1 && (
              <select aria-label="Année du bilan" title="Choisir l’année du bilan" value={year}
                onChange={(e) => { const y = Number(e.target.value); setYear(y); setMonth(y === today.getFullYear() ? today.getMonth() : 11); }}
                className="no-print ml-1 rounded-md border border-line bg-bg-card px-1.5 py-0.5 text-xs text-ink">
                {[...years].sort((a, b) => b - a).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {mode === 'month' && <button aria-label="Mois suivant" disabled={month >= lastMonth} onClick={() => setMonth(month + 1)} className="no-print rounded-md p-1 text-ink-muted hover:bg-bg-hover disabled:opacity-30"><ChevronRight size={16} /></button>}
          </div>
        </div>
        <button onClick={() => window.print()} className="no-print btn-ghost flex items-center gap-1.5" title="Ouvre l’impression : choisis « Enregistrer au format PDF »"><Download size={15} /> Télécharger en PDF</button>
      </div>

      {b.change === null ? (
        <p className={`${card} px-5 py-4 text-sm text-ink-muted`}>{b.partialFrom
          ? `Pas encore assez d’historique : l’appli a noté ton patrimoine pour la première fois le ${b.partialFrom.split('-').reverse().join('/')}. Le bilan s’affichera dès le lendemain, en comparant les deux jours.`
          : 'Pas encore d’historique pour cette période : l’appli enregistre ton patrimoine chaque jour où elle est ouverte, à partir de ton premier lancement.'}</p>
      ) : b.partialFrom && (
        <p className="text-xs text-ink-muted">L’historique commence le {b.partialFrom.split('-').reverse().join('/')} : le bilan part de ce jour-là.</p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: 'Patrimoine net', v: b.endNet !== null ? eur0(b.endNet) : '—', s: b.change !== null ? `${signed(b.change)} ${period}` : '', t: tone(b.change), p: vsPrev(b.change, prev?.change) },
          { l: 'Mis de côté', v: eur0(b.saved), s: b.savingRate !== null ? `taux d’épargne ${fr(b.savingRate * 100, 1)} %` : 'versements et capital remboursé', t: 'text-ink-muted', p: vsPrev(b.saved, prev?.saved)?.replace(/[+−]/, '') },
          { l: 'Marchés', v: b.markets !== null ? signed(b.markets) : '—', s: 'hors versements et dividendes', t: 'text-ink-muted', vt: tone(b.markets), p: vsPrev(b.markets, prev?.markets) },
          { l: 'Dividendes', v: eur0(b.dividends), s: `frais d’ordres payés : ${eur0(b.fees)}`, t: 'text-ink-muted', p: vsPrev(b.dividends, prev?.dividends)?.replace(/[+−]/, '') },
        ].map((x) => (
          <div key={x.l} className={`${card} px-4 py-3`}>
            <div className="text-xs text-ink-muted">{x.l}</div>
            <div className={`num mt-0.5 text-xl font-semibold ${x.vt ?? 'text-ink'}`}>{x.v}</div>
            <div className={`num mt-0.5 text-xs ${x.t}`}>{x.s}</div>
            {x.p && <div className="num mt-0.5 text-[11.5px] text-ink-faint" title="Le même chiffre pour le mois d’avant, pour comparer">{x.p}</div>}
          </div>
        ))}
      </div>

      {(() => {
        const from = b.partialFrom ?? b.from;
        const p0 = at(pf, new Date(new Date(`${from}T12:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10)) ?? null;
        const gain = pf.length ? investGain(state, pf, p0 && p0.date < from ? p0.date : from, b.to) : null;
        return <BilanInvest state={state} from={from} to={b.to} gain={gain} startValue={p0?.value ?? null} dividends={b.dividends} />;
      })()}

      {b.change !== null && (
        <section className={`${card} px-5 py-4`}>
          <h2 className="text-[15px] font-semibold text-ink">D’où vient l’écart {mode === 'month' ? 'du mois' : 'de l’année'}</h2>
          <table className="num mt-2 w-full text-[13px]">
            <tbody>
              {b.parts.map((p) => (
                <tr key={p.label} className="border-t border-line"><td className="py-2 text-ink">{p.label}</td><td className={`py-2 text-right font-semibold ${tone(p.value)}`}>{signed(p.value)}</td></tr>
              ))}
              <tr className="border-t-2 border-line"><td className="py-2 font-semibold text-ink">Total</td><td className={`py-2 text-right font-semibold ${tone(b.change)}`}>{signed(b.change)}</td></tr>
            </tbody>
          </table>
        </section>
      )}

      {mode === 'year' && b.months && b.months.some((m) => m.change !== null) && (
        <section className={`${card} px-5 py-4`}>
          <h2 className="text-[15px] font-semibold text-ink">Mois par mois</h2>
          <div className="mt-2 h-[200px]">
            {printing ? (
              <BarChart width={640} height={200} data={b.months.map((m) => ({ mois: SHORT[Number(m.ym.slice(5)) - 1], ecart: m.change }))}>
                <XAxis dataKey="mois" tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => (Math.abs(Number(v)) < 10000 ? `${fr(Number(v) / 1000, 1)} k` : `${fr(Number(v) / 1000, 0)} k`)} />
                <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => signed(v), name: () => 'Écart du patrimoine' })} />
                <Bar dataKey="ecart" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {b.months.map((m) => <Cell key={m.ym} fill={(m.change ?? 0) >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))'} />)}
                </Bar>
              </BarChart>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={b.months.map((m) => ({ mois: SHORT[Number(m.ym.slice(5)) - 1], ecart: m.change }))}>
                <XAxis dataKey="mois" tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => (Math.abs(Number(v)) < 10000 ? `${fr(Number(v) / 1000, 1)} k` : `${fr(Number(v) / 1000, 0)} k`)} />
                <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => signed(v), name: () => 'Écart du patrimoine' })} />
                <Bar dataKey="ecart" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {b.months.map((m) => <Cell key={m.ym} fill={(m.change ?? 0) >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </section>
      )}

      <section className={`${card} grid gap-4 px-5 py-4 sm:grid-cols-2`}>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Budget {mode === 'month' ? 'du mois' : 'de l’année'}</h2>
          <p className="num mt-1.5 text-[13px] text-ink">Revenus {eur0(b.income)} · dépenses {eur0(b.spent)}{b.spentFromStatements && <span className="text-ink-muted"> (prévu {eur0(b.spentPlanned)})</span>}</p>
          <p className="mt-1 text-xs text-ink-muted">{b.spentFromStatements ? 'Dépenses tirées de tes relevés importés.' : 'Dépenses prévues au budget (aucun relevé importé pour cette période).'}</p>
        </div>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Plus gros postes</h2>
          {b.topSpend.length ? (
            <ul className="num mt-1.5 space-y-0.5 text-[13px]">
              {b.topSpend.map(([c, v]) => <li key={c} className="flex justify-between gap-3"><span className="text-ink">{c}</span><span className="text-ink-muted">{eur0(v)}</span></li>)}
            </ul>
          ) : <p className="mt-1.5 text-[13px] text-ink-muted">Aucune dépense notée.</p>}
        </div>
      </section>
    </div>
  );
}
