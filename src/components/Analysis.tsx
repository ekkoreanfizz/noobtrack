import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { upcomingDividends } from '@/dividendsAuto';
import { getMonthData } from '@/budgetPlan';
import { useDaily } from '@/useDaily';
import { eur, fr } from '@/format';
import { SortTh, useSort } from '@/components/SortHeader';
import WatchBadge, { useSignals } from '@/components/analysis/WatchBadge';
import Watchlist from '@/components/analysis/Watchlist';
import { toneCls } from '@/components/analysis/DividendSheet';
import DividendCalendar from '@/components/analysis/DividendCalendar';
import DividendProjectionCard from '@/components/analysis/DividendProjectionCard';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import TodayList, { type TodaySummary } from '@/components/analysis/TodayList';
import AnalysisHero from '@/components/analysis/AnalysisHero';
import { WATCH_KEY, type WatchItem } from '@/watchlist';
import { useLocalStorage } from '@/useLocalStorage';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const card = `${DASH_FRAME} px-5 py-4 sm:px-6`;
const TABS = [
  { id: 'jour', label: 'À regarder aujourd’hui', hint: 'Les figures et les signaux du jour sur tes titres et ta watchlist' },
  { id: 'watch', label: 'Watchlist', hint: 'Les titres que tu surveilles sans les avoir' },
  { id: 'lignes', label: 'Tes titres', hint: 'Tes lignes : variation du jour, rendement, dividende' },
  { id: 'dividendes', label: 'Dividendes', hint: 'Le calendrier des versements et leur projection' },
] as const;
type SubTab = (typeof TABS)[number]['id'];
const COLS = { name: 'text', day: 'number', value: 'number', yield: 'number', yoc: 'number', total: 'number' } as const;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink-muted');

/** "Analyse des titres": each line's dividend and day, the dividend calendar and its projection. */
const UNREAD = 'Pas lu pour l’instant : l’historique de tes lignes n’a pas pu être lu sur Yahoo Finance (connexion). Il s’affichera dès que la lecture réussira.';

export default function Analysis({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ok'>('loading');
  const [open, setOpen] = useState<string | null>(null);
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [sub, setSub] = useLocalStorage<SubTab>('noobtrack-analyse-onglet', 'jour');
  const openLine = (k: string) => setOpen(k);
  const daily = useDaily(state);
  const load = () => {
    setStatus('loading');
    fetchDividendHistory(state).then((r) => { setResults(r); setStatus('ok'); }).catch(() => setStatus('error'));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [state.brokerOrders.length]);
  // A watchlist fiche opened from « À regarder aujourd’hui » lives in the watchlist: show its tab.
  useEffect(() => {
    const on = () => setSub('watch');
    window.addEventListener('noobtrack-watch-open', on);
    return () => window.removeEventListener('noobtrack-watch-open', on);
  }, [setSub]);
  const lines = useMemo(() => (results ? lineDividends(state, results) : []), [state, results]);
  // Nothing could be read (no connection): say so instead of « no dividend ».
  const allFailed = status === 'error' || (!!results && !lines.length && Object.values(results).length > 0 && Object.values(results).every((r) => 'error' in r));
  const upcoming = useMemo(() => (results ? upcomingDividends(state, results) : []), [state, results]);
  const { sort, toggle, apply } = useSort('analyse-titres', COLS, { key: 'value', dir: 'desc' });
  const envName = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '';
  const dayOf = (key: string) => daily?.get(key)?.pct ?? null;
  const rows = apply(lines, (l, k) => k === 'name' ? l.name : k === 'day' ? dayOf(l.key) : k === 'value' ? l.value : k === 'yield' ? l.yieldPct : k === 'yoc' ? l.yocPct : l.totalReturnPct);
  const savingDefault = (getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0) * 12;
  const sheet = open ? lines.find((l) => l.key === open) : null;
  const symOf = (l: { key: string; ticker: string }) => daily?.get(l.key)?.symbol ?? l.ticker;
  const signals = useSignals(lines.map(symOf));
  const th = 'py-2 font-normal';
  const watched = (() => { try { return JSON.parse(localStorage.getItem(WATCH_KEY) ?? '[]') as WatchItem[]; } catch { return []; } })();
  const titles = [
    ...lines.map((l) => ({ symbol: symOf(l), name: l.name, from: 'ligne' as const, open: () => openLine(l.key) })),
    ...watched.map((w) => ({ symbol: w.symbol, name: w.name, from: 'watchlist' as const, open: () => window.dispatchEvent(new CustomEvent('noobtrack-watch-open', { detail: w.symbol })) })),
  ];

  if (!state.brokerOrders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA')) {
    return (
      <div className="mx-auto max-w-[1160px]">
        <h1 className="font-display text-[28px] font-semibold text-ink">Analyse des titres</h1>
        <div className={`${card} mt-4 text-center`}><p className="text-[15px] font-semibold text-ink">Ajoute une première ligne</p>
          <p className="mt-1 text-[13px] text-ink-muted">Dès que tu as une action ou un ETF dans Investissements, tu verras ici son dividende, sa régularité et le calendrier des versements.</p></div>
        <div className="mt-5"><Watchlist state={state} set={set} /></div>
      </div>
    );
  }
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold text-ink">Analyse des titres</h1>
        <p className="text-[13px] text-ink-muted">Ce qu’il faut regarder aujourd’hui, ta watchlist, tes titres et leurs dividendes. PEA et comptes-titres (l’assurance vie et le PER réinvestissent leurs dividendes).</p>
      </div>
      {titles.length > 0 && <AnalysisHero summary={summary} lines={lines.length} watched={watched.length} />}
      <div role="tablist" aria-label="Partie affichée" className="flex flex-wrap gap-1 self-start rounded-full border-[1.5px] border-line-strong/60 bg-bg-card p-1 shadow-[0_2px_0_rgb(var(--line))]">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={sub === t.id} onClick={() => setSub(t.id)} title={t.hint}
            className={`rounded-full px-4 py-1.5 text-[13.5px] ${sub === t.id ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>

      <div hidden={sub !== 'jour'}>{titles.length ? <TodayList titles={titles} onSummary={setSummary} /> : (
        <section className={card} aria-label="À regarder aujourd’hui">
          <h2 className="text-[15px] font-semibold text-ink">À regarder aujourd’hui</h2>
          <p className="mt-1 text-[13px] text-ink-muted">{status === 'loading' ? 'Lecture de tes titres…' : 'Tes titres n’ont pas pu être lus sur Yahoo Finance pour l’instant (connexion). Ajoute aussi des titres à ta watchlist pour les suivre ici.'}</p>
        </section>
      )}</div>

      <div hidden={sub !== 'watch'}><Watchlist state={state} set={set} /></div>

      <section hidden={sub !== 'lignes'} className={card} aria-label="Tes titres">
        <div className="flex items-baseline justify-between gap-2"><h2 className="text-[15px] font-semibold text-ink">Tes titres</h2><span className="text-xs text-ink-muted">Clique sur une ligne pour sa fiche : cours, risque et dividende</span></div>
        {status === 'loading' && !results ? <p className="mt-3 text-[13px] text-ink-muted">Lecture de l’historique des dividendes…</p> : allFailed ? (
          // Read, but nothing usable for any line (each one failed): say it instead of an empty table.
          <p className="mt-3 text-[13px] text-ink-muted">Aucune de tes lignes n’a pu être lue sur Yahoo Finance (connexion, ou tickers inconnus). <button onClick={load} className="font-semibold text-brand hover:underline">Réessayer</button></p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="num w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
                <SortTh k="name" label="Ligne" sort={sort} onSort={toggle} className={th} />
                <SortTh k="day" label="Aujourd’hui" sort={sort} onSort={toggle} right className={`${th} text-right`} title="Variation depuis la clôture de la veille" />
                <SortTh k="value" label="Montant" sort={sort} onSort={toggle} right className={`${th} text-right`} />
                <SortTh k="yield" label="Rendement" sort={sort} onSort={toggle} right className={`${th} text-right`} title="Dividendes des 12 derniers mois ÷ cours" />
                <SortTh k="yoc" label="Sur ton PRU" sort={sort} onSort={toggle} right className={`${th} text-right`} title="Dividendes des 12 derniers mois ÷ ton prix de revient" />
                <th className={`${th} pl-4`}>Dividende</th>
                <SortTh k="total" label="Rendement total" sort={sort} onSort={toggle} right className={`${th} text-right`} title="Hausse du cours + dividendes notés, sur ce que tu as payé" />
              </tr></thead>
              <tbody>
                {rows.map((l) => {
                  const d = dayOf(l.key);
                  const first = l.tags[0];
                  return (
                    <tr key={l.key} onClick={() => openLine(l.key)} className="cursor-pointer border-b border-line last:border-0 hover:bg-bg-hover/60" title="Ouvrir la fiche : cours, risque et dividende">
                      <td className="py-2.5 pr-3"><div className="font-medium text-ink">{l.name}<WatchBadge signals={signals[symOf(l)]} /></div><div className="text-xs text-ink-muted">{envName(l.envelopeId)} · {l.ticker}</div></td>
                      <td className={`py-2.5 text-right ${d === null ? 'text-ink-faint' : tone(d)}`}>{d === null ? '—' : `${d >= 0 ? '+' : '−'}${fr(Math.abs(d), 2)}\u00a0%`}</td>
                      <td className="py-2.5 text-right text-ink">{eur(l.value)}</td>
                      <td className="py-2.5 text-right text-ink">{l.yieldPct === null ? <span className="text-ink-faint">—</span> : `${fr(l.yieldPct, 2)}\u00a0%`}</td>
                      <td className="py-2.5 text-right text-ink-muted">{l.yocPct === null ? '—' : `${fr(l.yocPct, 2)}\u00a0%`}</td>
                      <td className="py-2.5 pl-4">{first ? <span title={first.hint} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${toneCls[first.tone]}`}>{first.label}</span> : <span className="text-xs text-ink-faint">{l.perShare12 > 0 ? '' : 'pas de dividende'}</span>}</td>
                      <td className={`py-2.5 text-right ${l.totalReturnPct === null ? 'text-ink-faint' : tone(l.totalReturnPct)}`}>{l.totalReturnPct === null ? '—' : `${l.totalReturnPct >= 0 ? '+' : ''}${fr(l.totalReturnPct, 1)}\u00a0%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {results && !rows.length && <p className="mt-3 text-[13px] text-ink-muted">Aucune ligne de PEA ou de compte-titres à analyser : l’historique des dividendes de tes lignes n’a pas pu être lu sur Yahoo Finance, ou tes titres sont tous dans une assurance vie ou un PER. <button onClick={load} className="font-semibold text-brand hover:underline">Réessayer</button></p>}
          </div>
        )}
      </section>

      <div className={`${sub === 'dividendes' ? 'flex' : 'hidden'} flex-col gap-4`}>
      <section className={card} aria-label="Calendrier des dividendes">
        <h2 className="mb-3 text-[15px] font-semibold text-ink">Calendrier des dividendes</h2>
        {allFailed ? <p className="text-[13px] text-ink-muted">{UNREAD}</p> : results ? <DividendCalendar state={state} upcoming={upcoming} lines={lines} onOpen={openLine} /> : <p className="text-[13px] text-ink-muted">{status === 'loading' ? 'Lecture…' : '—'}</p>}
      </section>

      <section className={card} aria-label="Projection des dividendes">
        <h2 className="mb-2 text-[15px] font-semibold text-ink">Projection des dividendes</h2>
        {allFailed ? <p className="text-[13px] text-ink-muted">{UNREAD}</p> : results ? <DividendProjectionCard lines={lines} savingDefault={savingDefault || 3000} /> : <p className="text-[13px] text-ink-muted">{status === 'loading' ? 'Lecture…' : '—'}</p>}
      </section>
      </div>

      {sheet && <LineSheetModal key={sheet.key} line={sheet} dividend={sheet} state={state} set={set} accountName={envName(sheet.envelopeId)} onClose={() => setOpen(null)} />}
    </div>
  );
}
