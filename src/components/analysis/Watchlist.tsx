import GlideBox from '@/components/GlideBox';
import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { fetchCandles, type Candle } from '@/priceStats';
import { fetchPricesBatch, type PriceQuote } from '@/services/priceService';
import { watchSignals } from '@/chartPatterns';
import WatchBadge from '@/components/analysis/WatchBadge';
import { watchStats, type WatchItem } from '@/watchlist';
import TickerSearch from '@/components/TickerSearch';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import TitleCard from '@/components/analysis/TitleCard';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { useIsins } from '@/useIsins';
import { eur, fr } from '@/format';

const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`);
const card = `${DASH_FRAME} px-6 py-4`;

/** A followed title as a « line » with no shares, for the sheet (« Cours et risque »). */
export const asLine = (w: WatchItem, price: number): LineDividend => ({
  key: `watch|${w.symbol}`, envelopeId: 'watch', ticker: w.symbol, name: w.name, kind: w.type ?? 'Action', qty: 0, value: 0, cost: 0, avgCost: 0, price,
  toEur: 1, perShare12: 0, yieldPct: null, yocPct: null, years: [], thisYear: 0, noCutYears: 0, cutYear: null, growthPct: null, received: 0, totalReturnPct: null,
  netFactor: 1, payoutRatio: null, tags: [],
});

/** « Ma watchlist »: price, day, 1 year, distance to the 200-day average, dividend yield; a click opens the sheet. */
export default function Watchlist({ state, set, items, setItems, next }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void;
  /** The followed titles (kept by the page, shared with « Analyser un titre »). */
  /** Day of the next results, by symbol. */
  next?: Map<string, string>;
  items: WatchItem[]; setItems: (v: WatchItem[] | ((p: WatchItem[]) => WatchItem[])) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [quotes, setQuotes] = useState<Map<string, PriceQuote>>(new Map());
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const [divs, setDivs] = useState<Record<string, { date: string; amount: number }[]>>({});
  const [open, setOpen] = useState<string | null>(null);
  // « À regarder aujourd’hui » opens a watchlist sheet by this event.
  useEffect(() => { const h = (e: Event) => setOpen((e as CustomEvent<string>).detail); window.addEventListener('noobtrack-watch-open', h); return () => window.removeEventListener('noobtrack-watch-open', h); }, []);
  const sig = items.map((i) => i.symbol).sort().join(',');

  useEffect(() => {
    if (!items.length) return;
    let live = true;
    const syms = items.map((i) => i.symbol);
    fetchPricesBatch(syms.map((ticker) => ({ ticker, exact: true }))).then((m) => live && setQuotes(m)).catch(() => {});
    fetchCandles(syms).then((r) => {
      if (!live) return;
      const out: Record<string, Candle[]> = {};
      for (const [t, x] of Object.entries(r)) if ('points' in x) out[t] = x.points;
      setCandles(out);
    }).catch(() => {});
    const from = new Date(); from.setFullYear(from.getFullYear() - 2);
    fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: syms, from: from.toISOString().slice(0, 10) }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!live || !j?.results) return;
        const out: Record<string, { date: string; amount: number }[]> = {};
        for (const [t, x] of Object.entries(j.results as Record<string, { dividends?: { date: string; amount: number }[] }>)) if (x.dividends) out[t] = x.dividends;
        setDivs(out);
      }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const rows = useMemo(() => items.map((w) => {
    const q = quotes.get(w.symbol.toUpperCase());
    const pts = candles[w.symbol];
    const price = q?.price ?? pts?.at(-1)?.close ?? null;
    return { w, price, day: q?.changePercent ?? null, signals: pts ? watchSignals(pts) : undefined, ...watchStats(pts, divs[w.symbol], price) };
  }), [items, quotes, candles, divs]);
  // The ISIN of a followed title is found by the app and kept with it.
  const isins = useIsins(items.filter((i) => !i.isin).map((i) => i.symbol));
  useEffect(() => {
    if (Object.keys(isins).length) setItems((all) => (all.some((i) => !i.isin && isins[i.symbol]) ? all.map((i) => (!i.isin && isins[i.symbol] ? { ...i, isin: isins[i.symbol] } : i)) : all));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isins]);
  const sheet = open ? rows.find((r) => r.w.symbol === open) : null;

  return (
    <section className={card} aria-label="Ma watchlist">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-[15px] font-semibold text-ink">Ma watchlist</h2>
          <p className="text-[13px] text-ink-muted">Les titres que tu suis sans les avoir · clique sur un titre pour sa fiche complète</p></div>
        {!adding && <button onClick={() => setAdding(true)} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover">+ Suivre un titre</button>}
      </div>
      {adding && (
        <div className="mt-3 flex max-w-xl items-start gap-2">
          <div className="flex-1"><TickerSearch autoFocus held={[]} onPick={(s) => {
            if (!items.some((i) => i.symbol === s.symbol)) setItems([...items, { symbol: s.symbol, name: s.name, ...(s.isin ? { isin: s.isin } : {}), ...(s.type ? { type: s.type } : {}), added: new Date().toISOString().slice(0, 10) }]);
            setAdding(false);
          }} /></div>
          <button onClick={() => setAdding(false)} className="btn-ghost text-[13px]">Annuler</button>
        </div>
      )}
      {!items.length ? (
        <p className="mt-3 text-[13px] text-ink-muted">Aucun titre suivi. Ajoute une action ou un ETF qui t’intéresse (nom, ticker ou ISIN) pour voir son cours, sa tendance et son dividende avant d’acheter.</p>
      ) : (
        <>
          <GlideBox order={rows.map((r) => r.w.symbol).join()} className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))]">
            {rows.map((r) => (
              <div key={r.w.symbol} data-glide={r.w.symbol} className="grid min-w-0"><TitleCard symbol={r.w.symbol} name={r.w.name} sub={`${r.w.symbol}${r.w.type ? ` · ${r.w.type}` : ''} · suivi depuis le ${r.w.added.split('-').reverse().join('/')}`}
                day={r.day} pts={candles[r.w.symbol]} isin={r.w.isin} fund={r.w.type === 'ETF' || r.w.type === 'Fonds'} yieldPct={r.yieldPct} badge={<WatchBadge signals={r.signals} results={next?.get(r.w.symbol.toUpperCase())} />}
                stats={[
                  { label: 'Cours', value: r.price ? eur(r.price) : '…', hint: 'Dans la devise du titre' },
                  { label: 'Sur 1 an', value: pct(r.yearPct), tone: r.yearPct ?? undefined, hint: 'Cours d’aujourd’hui contre celui d’il y a un an (hors dividendes)' },
                  { label: 'Moyenne 200 j', value: r.vsMm200 === null ? '—' : Math.abs(r.vsMm200) < 0.5 ? 'au niveau' : `${r.vsMm200 > 0 ? 'au-dessus' : 'en dessous'}`, tone: r.vsMm200 ?? undefined, hint: r.vsMm200 === null ? undefined : `Écart avec la moyenne des 200 dernières séances : ${pct(r.vsMm200, 0)}` },
                ]}
                onOpen={() => r.price && setOpen(r.w.symbol)} onRemove={() => setItems(items.filter((i) => i.symbol !== r.w.symbol))} /></div>
            ))}
          </GlideBox>
          <p className="mt-2 text-[11.5px] text-ink-faint">Règles fixes, ni avis ni conseil.</p>
          <p className="mt-1 text-[11.5px] text-ink-faint">Cours Yahoo Finance, relus à l’ouverture de la page.</p>
        </>
      )}
      {sheet && sheet.price && <LineSheetModal line={asLine(sheet.w, sheet.price)} dividend={null} state={state} set={set} accountName="Watchlist" isin={sheet.w.isin} peerStore={{ peers: sheet.w.peers ?? [], auto: sheet.w.peersAuto, save: (next) => setItems((all) => all.map((i) => (i.symbol === sheet.w.symbol ? { ...i, peers: next, peersAuto: 2 } : i))) }} subtitle={`Suivi depuis le ${sheet.w.added.split('-').reverse().join('/')} · cours ${eur(sheet.price)}`} list={{ items: rows.filter((r) => r.price).map((r) => ({ id: r.w.symbol, name: r.w.name, day: r.day })), title: 'Ta watchlist', at: sheet.w.symbol, go: setOpen }} onClose={() => setOpen(null)} />}
    </section>
  );
}
