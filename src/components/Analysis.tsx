import Help from '@/components/analysis/Help';
import Loading from '@/components/Loading';
import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { lineDividends, watchDividendHistory, type DivResults } from '@/dividendStats';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { eur, fr } from '@/format';
import WatchBadge, { useSignals } from '@/components/analysis/WatchBadge';
import Watchlist from '@/components/analysis/Watchlist';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import TodayList from '@/components/analysis/TodayList';
import TitleCard from '@/components/analysis/TitleCard';
import AlertsCard from '@/components/analysis/AlertsCard';
import { useAgenda } from '@/useAgenda';
import TitleColumn, { ListButton } from '@/components/analysis/TitleColumn';
import { essai, useFolded } from '@/essai';
import { cleanName } from '@/recap';
import { fetchPricesBatch } from '@/services/priceService';
import TitleTool from '@/components/analysis/TitleTool';
import { WATCH_CHANGED, WATCH_KEY, type WatchItem } from '@/watchlist';
import { lineKind } from '@/exposureLines';
import { useLocalStorage } from '@/useLocalStorage';
import PageTabs from '@/components/PageTabs';
import CompanyFinder from '@/components/scores/CompanyFinder';
import { useTitleSheet } from '@/components/analysis/useTitleSheet';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const card = `${DASH_FRAME} px-6 py-4`;
type View = 'mine' | 'watch' | 'find';
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;

/**
 * « Mes titres »: any title's sheet by its name (search on top), what moves today, a verdict per line, and the watchlist of the titles
 * studied before buying.
 */
export default function Analysis({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ok'>('loading');
  const [open, setOpen] = useState<string | null>(null);
  const [watch, setWatch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  useEffect(() => { const h = (e: Event) => setWatch((e as CustomEvent<WatchItem[]>).detail); window.addEventListener(WATCH_CHANGED, h); return () => window.removeEventListener(WATCH_CHANGED, h); }, [setWatch]);
  const [watchOpen, setWatchOpen] = useState<string | null>(null);
  const [view, setView] = useState<View>('mine');
  const [text, setText] = useState('');
  const next = new Map(useAgenda(state).events.filter((e) => e.kind === 'resultats' && e.ticker).map((e) => [e.ticker!.toUpperCase(), e.date]));
  const found = useTitleSheet({ state, set, watch, setWatch });
  const daily = useDaily(state);
  const load = () => {
    setStatus('loading');
    return watchDividendHistory(state, { got: (r) => { setResults(r); setStatus('ok'); }, failed: () => setStatus('error') });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [state.brokerOrders.length]);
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
  const lineTitles = lines.map((l) => ({ symbol: symOf(l), name: l.name, from: 'ligne' as const, isin: isinOf(l.ticker), fund: lineKind(state.holdings.find((h) => h.envelopeId === l.envelopeId && h.ticker === l.ticker)) === 'etf', open: () => setOpen(l.key) }));
  const watchTitles = watch.map((w) => ({ symbol: w.symbol, name: w.name, from: 'watchlist' as const, isin: w.isin, fund: w.type === 'ETF' || w.type === 'Fonds', open: () => { setView('watch'); setWatchOpen(w.symbol); } }));
  const titles = [...lineTitles, ...watchTitles];
  const hasLines = state.brokerOrders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA');

  const [folded] = useFolded(), colonne = essai() === 'a' && !folded, [days, setDays] = useState<Record<string, number | undefined>>({});
  const wsig = watch.map((w) => w.symbol).join(',');
  useEffect(() => {
    if (!colonne || !wsig) return;
    let live = true;
    fetchPricesBatch(wsig.split(',').map((ticker) => ({ ticker, exact: true }))).then((m) => { if (live) setDays(Object.fromEntries([...m].map(([k, q]) => [k, q.changePercent ?? undefined]))); }, () => {});
    return () => { live = false; };
  }, [wsig, colonne]);
  const shut = () => { setOpen(null); setWatchOpen(null); found.close(); };
  const at = found.sheet ? null : view === 'mine' && open ? open : view === 'watch' && watchOpen ? `watch|${watchOpen}` : null;
  const column = colonne && <TitleColumn at={at} view={at || found.sheet ? null : view} failed={false}
    groups={[{ id: 'mine', label: 'Mes titres', items: lines.map((l) => ({ id: l.key, name: cleanName(l.name), day: dayOf(l.key) })) }, { id: 'watch', label: 'Watchlist', items: watch.map((w) => ({ id: `watch|${w.symbol}`, name: w.name, day: days[w.symbol.toUpperCase()] })) }]}
    onView={(v) => { shut(); setView(v); }}
    pick={(id) => { shut(); if (id.startsWith('watch|')) { setView('watch'); setWatchOpen(id.slice(6)); } else { setView('mine'); setOpen(id); } }}
    search={<TitleTool narrow said={found.status} onPick={(s) => { shut(); void found.pick(s); }} state={state} set={set} watch={watch} setWatch={setWatch} onText={setText} />} />;

  const views: { id: View; label: string; count?: number }[] = [{ id: 'mine', label: 'Mes titres', count: lines.length }, { id: 'watch', label: 'Watchlist', count: watch.length }, { id: 'find', label: 'Entreprises notées' }];

  return (
    <div data-page-titres className={`mx-auto flex max-w-page flex-col gap-6 ${colonne ? 'pl-[300px]' : ''}`}>
      {column}
      <div className="flex items-center gap-4">
        {essai() === 'a' && <ListButton />}<h1 className="font-display text-[22px] font-semibold text-ink">{colonne ? views.find((v) => v.id === view)!.label : 'Mes titres'}</h1>
      </div>
      {!colonne && <><TitleTool onPick={essai() === 'a' ? (s) => { shut(); void found.pick(s); } : undefined} state={state} set={set} watch={watch} setWatch={setWatch} onText={setText} />
      <PageTabs label="Mes titres" tabs={views} value={view} onChange={setView} /></>}
      {view === 'find' ? <CompanyFinder text={text} status={found.status} onPick={(c) => found.pick({ symbol: c.symbol, name: c.name, type: 'Action' })} /> : <>
      {(view === 'mine' ? lineTitles : watchTitles).length > 0 && <TodayList key={view} titles={view === 'mine' ? lineTitles : watchTitles} />}
      <AlertsCard state={state} onOpen={(symbol, name) => { const t = titles.find((x) => x.symbol === symbol); if (t) t.open(); else void found.pick({ symbol, name }); }} />
        {view === 'mine' && (!hasLines ? (
          <section className={`${card} text-center`}><p className="text-[15px] font-medium text-ink">Ajoute une première ligne</p>
            <p className="mt-1 text-[13px] text-ink-muted">Dès que tu as une action ou un ETF dans Investissements, tu verras ici ce qui bouge et le verdict de chaque titre. En attendant, cherche un titre en haut de la page.</p></section>
        ) : (
          <>
            <section className={card} aria-label="Tes titres">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[15px] font-semibold text-ink">Tes titres <span className="num font-normal text-ink-muted">{lines.length}</span><Help text="Tes lignes de PEA et de comptes-titres. Clique sur un titre pour sa fiche complète. Règles fixes, ni avis ni conseil." /></h2></div>
              {status === 'loading' && !results ? <Loading text="Lecture de tes titres…" className="mt-3" /> : allFailed || !lines.length ? (
                <p className="mt-3 text-[13px] text-ink-muted">Tes titres n’ont pas pu être lus sur Yahoo Finance (connexion, ou tickers inconnus). <button onClick={load} className="font-medium text-brand hover:underline">Réessayer</button></p>
              ) : (
                <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))]">
                  {lines.map((l) => (
                    <TitleCard key={l.key} symbol={daily?.get(l.key)?.symbol ?? (l.ticker.includes('.') ? l.ticker : undefined)} name={l.name} sub={`${envName(l.envelopeId)} · ${l.ticker}`} day={dayOf(l.key)} pts={candles[symOf(l)]} isin={isinOf(l.ticker)} fund={lineKind(state.holdings.find((h) => h.envelopeId === l.envelopeId && h.ticker === l.ticker)) === 'etf'} dividend={l}
                      badge={<WatchBadge signals={signals[symOf(l)]} results={next.get(symOf(l).toUpperCase())} />} onOpen={() => setOpen(l.key)}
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
        ))}
      {view === 'watch' && <Watchlist open={watchOpen} setOpen={setWatchOpen} state={state} set={set} items={watch} setItems={setWatch} next={next} />}
      </>}
      {found.sheet}

      {sheet && <LineSheetModal list={{ items: lines.map((l) => ({ id: l.key, name: l.name, day: dayOf(l.key) })), at: sheet.key, go: setOpen }} line={sheet} dividend={sheet} state={state} set={set} accountName={envName(sheet.envelopeId)} onClose={() => setOpen(null)} />}
    </div>
  );
}
