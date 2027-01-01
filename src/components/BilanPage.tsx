import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import type { AppState } from '@/types';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import BilanInvest from '@/components/BilanInvest';
import { at, investReturn, settled } from '@/netWorthPeriod';
import { computeBilan } from '@/bilan';
import { dayFr } from '@/chartDates';
import { eur0, fr, isoLocal } from '@/format';
import { chartTip } from '@/components/ChartTip';
import TipLines, { type TipLine } from '@/components/TipLines';
import { useChartColors } from '@/theme';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import BilanHero from '@/components/bilan/BilanHero';
import PostsTable from '@/components/bilan/PostsTable';
import YearCards from '@/components/bilan/YearCards';
import PageTabs from '@/components/PageTabs';
import { markReportSeen, readAutomations, readyMonth } from '@/automations';
import { usePrinting } from '@/usePrinting';
import { storyYear } from '@/yearStory';

/** 12 000 → « 12 k » on the axis; a plain space would send the « k » to a second line. */
const kilo = (v: number | string) => (Number(v) === 0 ? '0' : `${fr(Number(v) / 1000, Math.abs(Number(v)) < 10000 ? 1 : 0)}\u00a0k`);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const shortDate = (iso: string) => `Au ${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

type Props = { state: AppState; year: number; years?: number[]; stateFor?: (y: number) => AppState | undefined };

/** A past year: dated entries (orders, deposits, dividends) come from today's data, the budget from that year's. */
function useYearView({ state, year: currentYear, stateFor }: Props, year: number): AppState {
  return useMemo(() => {
    const past = year !== currentYear ? stateFor?.(year) : undefined;
    return past ? { ...state, budgetMonths: past.budgetMonths, incomeSources: past.incomeSources, budgetExpenses: past.budgetExpenses, budgetSavings: past.budgetSavings } : state;
  }, [state, year, currentYear, stateFor]);
}

type Tab = 'month' | 'year';

/** Two cards side by side; a card alone takes the whole line. On paper, one under the other. */
const PAIR = 'grid grid-cols-1 gap-4 lg:grid-cols-2 print:block print:space-y-4 print:!break-inside-auto [&>*]:min-w-0 [&>:only-child]:col-span-full';

/** The year on a wide window: three cards on a line, when there are three. */
const TRIO = `${PAIR} min-[1800px]:has-[>:nth-child(3)]:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)]`;

/** The page « Bilan » in two tabs: a month, a year. */
export default function BilanPage(props: Props) {
  const [tab, setTab] = useState<Tab>('month');
  const tabs = <div className="no-print mt-3"><PageTabs label="Bilan" tabs={[{ id: 'month', label: 'Mois' }, { id: 'year', label: 'Année' }]} value={tab} onChange={(t: Tab) => { setTab(t); document.getElementById('main-scroll')?.scrollTo({ top: 0 }); }} /></div>;
  return <Period {...props} mode={tab} tabs={tabs} />;
}

/** Bilan of a month or of the year: net worth, money put aside, markets, budget. Printable as a PDF. */
function Period({ mode, tabs, ...props }: Props & { mode: 'month' | 'year'; tabs: ReactNode }) {
  const { state, year: currentYear, years = [currentYear], stateFor } = props;
  const recorded = useNetWorthSnapshots(), pf = usePortfolioSnapshots();
  // As on the overview: the days the accounts were typed in are left out, and a property typed in during the first month was already owned.
  const { days: snaps, all } = useMemo(() => settled(recorded, pf), [recorded, pf]);
  // The first days of a month, the month just over comes first: its report is ready.
  const [ready] = useState(() => { const ym = readAutomations().monthly ? readyMonth(all) : null; return ym && years.includes(Number(ym.slice(0, 4))) ? ym : null; });
  useEffect(() => { if (ready) markReportSeen(ready); }, [ready]);
  // « Année » opens on the year just over until the end of March; a year picked by hand holds for both tabs.
  const [picked, setPicked] = useState(() => ({ month: ready ? Number(ready.slice(0, 4)) : currentYear, year: storyYear(years) }));
  const year = picked[mode];
  const view = useYearView(props, year);
  const cc = useChartColors();
  const today = new Date();
  const printing = usePrinting();
  const [month, setMonth] = useState(ready ? Number(ready.slice(5)) - 1 : year === today.getFullYear() ? today.getMonth() : 11);
  const b = useMemo(() => computeBilan(view, snaps, year, mode === 'month' ? month : null, today, pf), [view, snaps, pf, year, mode, month]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where the change of a month of the year comes from: worked out when its bar is hovered, then kept.
  const causes = useMemo(() => {
    const kept = new Map<string, TipLine[]>();
    return (ym: string) => { if (!kept.has(ym)) kept.set(ym, computeBilan(view, snaps, year, Number(ym.slice(5)) - 1, new Date(), pf).parts.filter((p) => Math.abs(p.value) > 0.5)); return kept.get(ym)!; };
  }, [view, snaps, pf, year]);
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
  const invested = b.markets === null ? null : b.markets + b.dividends;
  const typing = all.length > 0 && snaps[0].date > all[0].date, startDay = snaps[0] ? dayFr(snaps[0].date) : '';
  // Net worth at the end of a month spent typing the accounts in: known, even without a change to show.
  const endNet = b.endNet ?? all.filter((s) => s.date <= b.to).at(-1)?.total ?? null;
  const title = mode === 'month' ? `${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)} ${year}` : `Année ${year}`;
  const lastMonth = year === today.getFullYear() ? today.getMonth() : 11;
  const card = DASH_FRAME;
  const period = mode === 'month' ? 'sur le mois' : 'sur l’année';

  return (
    <div className="bilan-print mx-auto flex max-w-page flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-[22px] font-semibold text-ink">Bilan</h1>
          <button onClick={() => window.print()} className="btn-primary no-print py-1.5 text-[13px]" title="Ouvre l’impression : choisis « Enregistrer au format PDF »"><Download size={15} /> Télécharger en PDF</button>
        </div>
        {tabs}
      </div>
      {ready && mode === 'month' && ready === `${year}-${String(month + 1).padStart(2, '0')}` && <p className="no-print rounded-lg bg-gain/10 px-4 py-2 text-[13.5px] text-ink">Ton bilan du mois est prêt : « Télécharger en PDF » pour le garder.</p>}

      <BilanHero endNet={endNet} change={b.change} period={period} parts={b.parts}
        empty={b.change === null ? (typing && snaps[0].date >= b.from && b.to < isoLocal(today)
          ? `Tu as fini de remplir l’appli le ${startDay}. Le bilan commence après ce jour-là, pour ne pas prendre ce que tu as saisi pour un gain.`
          : b.partialFrom
          ? `Pas encore assez d’historique : l’appli a noté ton patrimoine pour la première fois le ${b.partialFrom.split('-').reverse().join('/')}. Le bilan s’affichera dès le lendemain, en comparant les deux jours.`
          : 'Pas encore d’historique pour cette période : l’appli enregistre ton patrimoine chaque jour où elle est ouverte, à partir de ton premier lancement.') : undefined}
        tiles={[
          { label: 'Mis de côté', value: eur0(b.saved), sub: b.savedLoans > 0.5 ? 'dont crédit remboursé' : typing && b.partialFrom ? `net versé depuis le ${dayFr(b.from)}` : 'versé, moins les retraits', tip: `Versements sur tes comptes${b.savedLoans > 0.5 ? ' et capital de crédit remboursé' : ''}, retraits déduits, depuis le ${dayFr(b.from)}`, before: vsPrev(b.saved, prev?.saved)?.replace(/[+−]/, '') },
          { label: 'Taux d’épargne', value: b.savingRate !== null ? `${fr(b.savingRate * 100, 1)}\u00a0%` : '—', sub: b.savedFrom ? `depuis ${MONTHS[Number(b.savedFrom.slice(5, 7)) - 1]}, début du suivi` : b.savingRate !== null && b.savingRate > 1 ? 'plus que tes revenus' : 'de tes revenus', tip: `Ce que tu as mis de côté, divisé par tes revenus des mêmes mois${b.savingRate !== null && b.savingRate > 1 ? '. Plus de 100 % : une partie de l’argent versé était déjà à toi. Tu peux le dire dans l’historique du compte, menu « ⋯ », « Argent déjà à toi »' : ''}`, before: prev && prev.savingRate !== null ? `en ${MONTHS[prevYm.m]} : ${fr(prev.savingRate * 100, 1)}\u00a0%` : null },
          { label: 'Placements', value: invested !== null ? signed(invested) : '—', sub: 'marchés et dividendes', tip: 'Ce que tes placements ont rapporté ou perdu, dividendes compris, sans compter ce que tu as versé', before: vsPrev(invested, prev && prev.markets !== null ? prev.markets + prev.dividends : null) },
        ]}
        nav={(
          <div className="flex items-center gap-2 text-[13px]">
            {mode === 'month' && <button aria-label="Mois précédent" disabled={month === 0} onClick={() => setMonth(month - 1)} className="no-print grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronLeft size={16} /></button>}
            <span className="font-medium text-white">{title}</span>
            {mode === 'month' && <button aria-label="Mois suivant" disabled={month >= lastMonth} onClick={() => setMonth(month + 1)} className="no-print grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronRight size={16} /></button>}
            {years.length > 1 && (
              <select aria-label="Année du bilan" title="Choisir l’année du bilan" value={year}
                onChange={(e) => { const y = Number(e.target.value); setPicked({ month: y, year: y }); setMonth(y === today.getFullYear() ? today.getMonth() : 11); }}
                className="no-print ml-1 rounded-full border border-white/25 bg-white/10 px-2 py-0.5 text-xs text-white">
                {[...years].sort((a, b) => b - a).map((y) => <option key={y} value={y} className="text-ink">{y}</option>)}
              </select>
            )}
          </div>
        )} />
      {b.change !== null && b.partialFrom && <p className="-mt-2 text-xs text-ink-muted">{typing ? `Tu as rempli l’appli jusqu’au ${startDay} : le bilan part de ce jour-là, pour ne pas prendre tes saisies pour un gain.` : <>L’historique commence le {b.partialFrom.split('-').reverse().join('/')} : le bilan part de ce jour-là.</>}</p>}

      <div className={mode === 'year' ? TRIO : PAIR}>
      {b.posts.length > 0 && <PostsTable posts={b.posts} from={b.partialFrom ? shortDate(b.partialFrom) : `Au 1er ${MONTHS[mode === 'month' ? month : 0]}`} to={shortDate(b.to)} />}

      {(() => {
        const from = b.partialFrom ?? b.from;
        const p0 = at(pf, new Date(new Date(`${from}T12:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10)) ?? null;
        const result = pf.length ? investReturn(state, pf, p0 && p0.date < from ? p0.date : from, b.to) : null;
        return <BilanInvest state={state} from={from} to={b.to} result={result} since={b.from} dividends={b.dividends} fees={b.fees} />;
      })()}
      {mode === 'year' && <YearCards state={view} year={year} part="saving" />}
      </div>

      <div className={mode === 'year' ? TRIO : PAIR}>
      {mode === 'year' && b.months && b.months.some((m) => m.change !== null) && (
        <section className={`${card} px-6 py-4`}>
          <h2 className="pb-1 text-[15px] font-semibold text-ink">Patrimoine mois par mois</h2>
          <div className="mt-2 h-[200px]">
            {printing ? (
              <BarChart width={565} height={200} data={b.months.map((m) => ({ ym: m.ym, mois: SHORT[Number(m.ym.slice(5)) - 1], ecart: m.change }))}>
                <XAxis dataKey="mois" tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} width={56} tickFormatter={kilo} />
                <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => signed(v), name: () => 'Écart du patrimoine', total: (r) => <TipLines sign lines={causes(String(r.ym))} /> })} />
                <Bar dataKey="ecart" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {b.months.map((m) => <Cell key={m.ym} fill={(m.change ?? 0) >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))'} />)}
                </Bar>
              </BarChart>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={b.months.map((m) => ({ ym: m.ym, mois: SHORT[Number(m.ym.slice(5)) - 1], ecart: m.change }))}>
                <XAxis dataKey="mois" tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: cc.muted }} axisLine={false} tickLine={false} width={56} tickFormatter={kilo} />
                <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => signed(v), name: () => 'Écart du patrimoine', total: (r) => <TipLines sign lines={causes(String(r.ym))} /> })} />
                <Bar dataKey="ecart" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {b.months.map((m) => <Cell key={m.ym} fill={(m.change ?? 0) >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </section>
      )}

      <section className={`${card} px-6 py-4`}>
        <h2 className="pb-1 text-[15px] font-semibold text-ink">Budget {mode === 'month' ? 'du mois' : 'de l’année'}</h2>
        <div className={`mt-3 grid gap-6 ${mode === 'year' ? '' : 'lg:grid-cols-2'}`}>
          <div>
            <div className="num amount-boxes gap-2">
              {[['Revenus', eur0(b.income)], [b.spentFromStatements ? (b.statementMonths < b.budgetMonths ? 'Dépensé et prévu' : 'Dépensé') : 'Dépenses prévues', eur0(b.spent)], ['Épargne', eur0(b.budgetSaved)], [b.left >= 0 ? 'Reste libre' : 'Il manque', eur0(Math.abs(b.left))]].map(([l, v]) => (
                <div key={l} className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2"><div className="text-xs text-ink-muted">{l}</div><div className="mt-0.5 text-[18px] font-medium text-ink">{v}</div></div>
              ))}
            </div>
            <p className="num mt-2 text-xs text-ink-muted">{b.spentFromStatements ? (b.statementMonths < b.budgetMonths ? `Relevés importés pour ${b.statementMonths} mois sur ${b.budgetMonths} : les autres mois comptent le budget prévu (prévu en tout : ${eur0(b.spentPlanned)}).` : `Dépenses tirées de tes relevés importés (prévu : ${eur0(b.spentPlanned)}).`) : 'Dépenses prévues au budget : aucun relevé importé pour cette période.'}</p>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Plus gros postes</div>
            {b.topSpend.length ? (
              <ul className="num mt-2 flex flex-col gap-2 text-[13px]">
                {b.topSpend.map(([c, v]) => (
                  <li key={c}>
                    <div className="flex justify-between gap-3"><span className="text-ink">{c}</span><span className="font-medium text-ink">{eur0(v)}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-line-soft"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${(v / Math.max(1, b.topSpend[0][1])) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[13px] text-ink-muted">Aucune dépense notée.</p>}
          </div>
        </div>
      </section>
      {mode === 'year' && <YearCards state={view} year={year} part="next" />}
      </div>
    </div>
  );
}
