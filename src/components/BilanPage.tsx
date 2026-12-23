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
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import BilanHero from '@/components/bilan/BilanHero';
import { NetCurve, VsPrevious, Waterfall } from '@/components/bilan/HeroVariants';
import { maquette } from '@/maquette';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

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
  const card = DASH_FRAME;
  const period = mode === 'month' ? 'sur le mois' : 'sur l’année';
  const mq = maquette();
  const curve = snaps.filter((x) => x.date >= (b.partialFrom ?? b.from) && x.date <= b.to).map((x) => ({ date: x.date, value: x.total }));
  const sentences = b.change === null ? [] : [
    `Ton patrimoine a ${b.change >= 0 ? 'gagné' : 'perdu'} ${eur0(Math.abs(b.change))} ${period}.`,
    `Tu as mis de côté ${eur0(b.saved)}${b.savingRate !== null ? `, soit ${fr(b.savingRate * 100, 0)}\u00a0% de tes revenus` : ''}.`,
    b.markets !== null ? `Les marchés ont ${b.markets >= 0 ? 'ajouté' : 'retiré'} ${eur0(Math.abs(b.markets))} à tes placements.` : 'Pas assez de cours pour mesurer les marchés.',
  ];
  const heroRight = mq === 'bilan1' ? <NetCurve points={curve} parts={b.parts} />
    : mq === 'bilan2' && b.startNet !== null && b.endNet !== null ? <Waterfall start={b.startNet} parts={b.parts} end={b.endNet} />
    : mq === 'bilan3' ? <VsPrevious prevLabel={MONTHS[prevYm.m]} sentences={sentences} rows={[
      { label: 'Écart du patrimoine', now: b.change ?? 0, before: prev?.change ?? null },
      { label: 'Mis de côté', now: b.saved, before: prev?.saved ?? null },
      { label: 'Marchés', now: b.markets ?? 0, before: prev?.markets ?? null },
      { label: 'Dividendes', now: b.dividends, before: prev?.dividends ?? null },
    ]} /> : undefined;

  return (
    <div className="bilan-print mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] text-ink-muted">Ton patrimoine, ce que tu as mis de côté, les marchés et le budget</div>
          <h1 className="font-display mt-1 text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Bilan</h1>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Période du bilan" className="flex gap-0.5 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card p-[3px] text-[13px]">
            {(['month', 'year'] as const).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-full px-3.5 py-1 ${mode === m ? 'bg-brand font-semibold text-white' : 'text-ink-muted hover:text-ink'}`}>{m === 'month' ? 'Mois' : 'Année'}</button>
            ))}
          </div>
          <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3.5 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover" title="Ouvre l’impression : choisis « Enregistrer au format PDF »"><Download size={15} /> Télécharger en PDF</button>
        </div>
      </div>

      <BilanHero right={heroRight} endNet={b.endNet} change={b.change} period={period} parts={b.parts}
        empty={b.change === null ? (b.partialFrom
          ? `Pas encore assez d’historique : l’appli a noté ton patrimoine pour la première fois le ${b.partialFrom.split('-').reverse().join('/')}. Le bilan s’affichera dès le lendemain, en comparant les deux jours.`
          : 'Pas encore d’historique pour cette période : l’appli enregistre ton patrimoine chaque jour où elle est ouverte, à partir de ton premier lancement.') : undefined}
        tiles={[
          { label: 'Mis de côté', value: eur0(b.saved), sub: b.savingRate !== null ? `taux d’épargne ${fr(b.savingRate * 100, 1)}\u00a0%` : 'versements et capital remboursé', tip: 'Versements sur tes comptes et capital de crédit remboursé', before: vsPrev(b.saved, prev?.saved)?.replace(/[+−]/, '') },
          { label: 'Marchés', value: b.markets !== null ? signed(b.markets) : '—', sub: 'hors versements et dividendes', tip: 'Ce que tes placements ont gagné ou perdu, sans compter ce que tu as versé', before: vsPrev(b.markets, prev?.markets) },
          { label: 'Dividendes', value: eur0(b.dividends), sub: `frais d’ordres : ${eur0(b.fees)}`, tip: 'Dividendes reçus et frais payés sur tes ordres de bourse', before: vsPrev(b.dividends, prev?.dividends)?.replace(/[+−]/, '') },
        ]}
        nav={(
          <div className="flex items-center gap-2 text-[13px]">
            {mode === 'month' && <button aria-label="Mois précédent" disabled={month === 0} onClick={() => setMonth(month - 1)} className="no-print grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronLeft size={16} /></button>}
            <span className="font-semibold text-white">{title}</span>
            {mode === 'month' && <button aria-label="Mois suivant" disabled={month >= lastMonth} onClick={() => setMonth(month + 1)} className="no-print grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronRight size={16} /></button>}
            {years.length > 1 && (
              <select aria-label="Année du bilan" title="Choisir l’année du bilan" value={year}
                onChange={(e) => { const y = Number(e.target.value); setYear(y); setMonth(y === today.getFullYear() ? today.getMonth() : 11); }}
                className="no-print ml-1 rounded-full border border-white/25 bg-white/10 px-2 py-0.5 text-xs text-white">
                {[...years].sort((a, b) => b - a).map((y) => <option key={y} value={y} className="text-ink">{y}</option>)}
              </select>
            )}
          </div>
        )} />
      {b.change !== null && b.partialFrom && <p className="-mt-2 text-xs text-ink-muted">L’historique commence le {b.partialFrom.split('-').reverse().join('/')} : le bilan part de ce jour-là.</p>}

      {(() => {
        const from = b.partialFrom ?? b.from;
        const p0 = at(pf, new Date(new Date(`${from}T12:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10)) ?? null;
        const gain = pf.length ? investGain(state, pf, p0 && p0.date < from ? p0.date : from, b.to) : null;
        return <BilanInvest state={state} from={from} to={b.to} gain={gain} startValue={p0?.value ?? null} dividends={b.dividends} />;
      })()}

      {mode === 'year' && b.months && b.months.some((m) => m.change !== null) && (
        <section className={`${card} px-5 py-4`}>
          <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Patrimoine mois par mois</h2>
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

      <section className={`${card} px-5 py-4`}>
        <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Budget {mode === 'month' ? 'du mois' : 'de l’année'}</h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="num grid grid-cols-3 gap-2">
              {[['Revenus', eur0(b.income)], [b.spentFromStatements ? 'Dépensé' : 'Dépenses prévues', eur0(b.spent)], [b.income - b.spent >= 0 ? 'Reste' : 'Il manque', eur0(Math.abs(b.income - b.spent))]].map(([l, v]) => (
                <div key={l} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5"><div className="text-xs text-ink-muted">{l}</div><div className="mt-0.5 text-[18px] font-semibold text-ink">{v}</div></div>
              ))}
            </div>
            <p className="num mt-2 text-xs text-ink-muted">{b.spentFromStatements ? `Dépenses tirées de tes relevés importés (prévu : ${eur0(b.spentPlanned)}).` : 'Dépenses prévues au budget : aucun relevé importé pour cette période.'}</p>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Plus gros postes</div>
            {b.topSpend.length ? (
              <ul className="num mt-1.5 flex flex-col gap-2 text-[13px]">
                {b.topSpend.map(([c, v]) => (
                  <li key={c}>
                    <div className="flex justify-between gap-3"><span className="text-ink">{c}</span><span className="font-semibold text-ink">{eur0(v)}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-line-soft"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${(v / Math.max(1, b.topSpend[0][1])) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1.5 text-[13px] text-ink-muted">Aucune dépense notée.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
