import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { eur, fr } from '@/format';
import WatchBadge, { useSignals } from '@/components/analysis/WatchBadge';
import Watchlist from '@/components/analysis/Watchlist';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import TodayList from '@/components/analysis/TodayList';
import TitleCard from '@/components/analysis/TitleCard';
import TitleTool from '@/components/analysis/TitleTool';
import { WATCH_KEY, type WatchItem } from '@/watchlist';
import { lineKind } from '@/exposureLines';
import { useLocalStorage } from '@/useLocalStorage';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const card = `${DASH_FRAME} px-5 py-4 sm:px-6`;
const TABS = [
  { id: 'mes', label: 'Mes titres', hint: 'Tes lignes : ce qui bouge aujourd’hui et le verdict de chacune' },
  { id: 'outil', label: 'Analyser un titre', hint: 'La fiche complète de n’importe quelle action ou ETF' },
  { id: 'watch', label: 'Watchlist', hint: 'Les titres que tu surveilles sans les avoir' },
] as const;
type SubTab = (typeof TABS)[number]['id'];
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;

/** « Analyse des titres »: my titles (what moves today, a verdict per line), a tool to analyse any title, the watchlist. */
export default function Analysis({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ok'>('loading');
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSub] = useLocalStorage<string>('noobtrack-analyse-onglet', 'mes');
  const sub: SubTab = TABS.some((t) => t.id === saved) ? (saved as SubTab) : 'mes';
  const [watch, setWatch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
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
  const lines = useMemo(() => (results ? lineDividends(state, results) : []).sort((a, b) => b.value - a.value), [state, results]);
  const allFailed = status === 'error' || (!!results && !lines.length && Object.values(results).length > 0 && Object.values(results).every((r) => 'error' in r));
  const envName = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '';
  const dayOf = (key: string) => daily?.get(key)?.pct ?? null;
  const symOf = (l: { key: string; ticker: string }) => daily?.get(l.key)?.symbol ?? l.ticker;
  const signals = useSignals(lines.map(symOf));
  const isinOf = (ticker: string) => state.brokerOrders.find((o) => o.ticker === ticker && o.isin)?.isin ?? state.holdings.find((h) => h.ticker === ticker && h.isin)?.isin;
  const sheet = open ? lines.find((l) => l.key === open) : null;
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const sig = [...new Set(lines.map(symOf))].sort().join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    fetchCandles(sig.split(',')).then((r) => {
      if (!live) return;
      const out: Record<string, Candle[]> = {};
      for (const [t, x] of Object.entries(r)) if ('points' in x) out[t] = x.points;
      setCandles(out);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [sig]);
  const lineTitles = lines.map((l) => ({ symbol: symOf(l), name: l.name, from: 'ligne' as const, open: () => setOpen(l.key) }));
  const watchTitles = watch.map((w) => ({ symbol: w.symbol, name: w.name, from: 'watchlist' as const, open: () => window.dispatchEvent(new CustomEvent('noobtrack-watch-open', { detail: w.symbol })) }));
  const hasLines = state.brokerOrders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA');

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold text-ink">Analyse des titres</h1>
        <p className="text-[13px] text-ink-muted">Tes titres et leur verdict, l’outil pour analyser n’importe quelle action ou ETF, et ta watchlist.</p>
      </div>
      <div role="tablist" aria-label="Partie affichée" className="flex flex-wrap gap-1 self-start rounded-full border-[1.5px] border-line-strong/60 bg-bg-card p-1 shadow-[0_2px_0_rgb(var(--line))]">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={sub === t.id} onClick={() => setSub(t.id)} title={t.hint}
            className={`rounded-full px-4 py-1.5 text-[13.5px] ${sub === t.id ? 'bg-brand font-semibold text-on-brand' : 'text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>

      <div hidden={sub !== 'mes'} className="flex-col gap-4 [&:not([hidden])]:flex">
        {!hasLines ? (
          <section className={`${card} text-center`}><p className="text-[15px] font-semibold text-ink">Ajoute une première ligne</p>
            <p className="mt-1 text-[13px] text-ink-muted">Dès que tu as une action ou un ETF dans Investissements, tu verras ici ce qui bouge et le verdict de chaque titre. En attendant, essaie « Analyser un titre ».</p></section>
        ) : (
          <>
            {lineTitles.length > 0 && <TodayList titles={lineTitles} />}
            <section className={card} aria-label="Tes titres">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[15px] font-semibold text-ink">Tes titres · {lines.length}</h2>
                <span className="text-xs text-ink-muted">PEA et comptes-titres · clique sur un titre pour sa fiche complète</span></div>
              {status === 'loading' && !results ? <p className="mt-3 text-[13px] text-ink-muted">Lecture de tes titres…</p> : allFailed || !lines.length ? (
                <p className="mt-3 text-[13px] text-ink-muted">Tes titres n’ont pas pu être lus sur Yahoo Finance (connexion, ou tickers inconnus). <button onClick={load} className="font-semibold text-brand hover:underline">Réessayer</button></p>
              ) : (
                <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))]">
                  {lines.map((l) => (
                    <TitleCard key={l.key} name={l.name} sub={`${envName(l.envelopeId)} · ${l.ticker}`} day={dayOf(l.key)} pts={candles[symOf(l)]} isin={isinOf(l.ticker)} fund={lineKind(state.holdings.find((h) => h.envelopeId === l.envelopeId && h.ticker === l.ticker)) === 'etf'} dividend={l}
                      badge={<WatchBadge signals={signals[symOf(l)]} />} onOpen={() => setOpen(l.key)}
                      stats={[
                        { label: 'Montant', value: eur(l.value, 0) },
                        { label: 'Gain total', value: l.totalReturnPct === null ? '—' : pct(l.totalReturnPct), tone: l.totalReturnPct ?? undefined, hint: 'Hausse du cours + dividendes notés, sur ce que tu as payé' },
                        { label: 'Dividende', value: l.yieldPct ? `${fr(l.yieldPct, 1)}\u00a0%` : '—', hint: 'Dividendes des 12 derniers mois ÷ cours' },
                      ]} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <div hidden={sub !== 'outil'}><TitleTool state={state} set={set} watch={watch} setWatch={setWatch} /></div>

      <div hidden={sub !== 'watch'} className="flex-col gap-4 [&:not([hidden])]:flex">
        {watchTitles.length > 0 && <TodayList titles={watchTitles} />}
        <Watchlist state={state} set={set} items={watch} setItems={setWatch} />
      </div>

      {sheet && <LineSheetModal key={sheet.key} line={sheet} dividend={sheet} state={state} set={set} accountName={envName(sheet.envelopeId)} onClose={() => setOpen(null)} />}
    </div>
  );
}
