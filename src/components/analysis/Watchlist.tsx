import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { fetchCandles, type Candle } from '@/priceStats';
import { fetchPricesBatch, type PriceQuote } from '@/services/priceService';
import { useLocalStorage } from '@/useLocalStorage';
import { watchSignals } from '@/chartPatterns';
import WatchBadge from '@/components/analysis/WatchBadge';
import { WATCH_KEY, watchStats, type WatchItem } from '@/watchlist';
import TickerSearch from '@/components/TickerSearch';
import LineSheetModal from '@/components/analysis/LineSheetModal';
import { eur, fr } from '@/format';

const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`);
const tone = (v: number | null | undefined) => (v === null || v === undefined ? 'text-ink-muted' : v >= 0 ? 'text-gain' : 'text-accent-red');
const card = 'rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4';

/** A followed title as a « line » with no shares, for the sheet (« Cours et risque »). */
const asLine = (w: WatchItem, price: number): LineDividend => ({
  key: `watch|${w.symbol}`, envelopeId: 'watch', ticker: w.symbol, name: w.name, kind: w.type ?? 'Action', qty: 0, value: 0, cost: 0, avgCost: 0, price,
  toEur: 1, perShare12: 0, yieldPct: null, yocPct: null, years: [], thisYear: 0, noCutYears: 0, cutYear: null, growthPct: null, received: 0, totalReturnPct: null,
  netFactor: 1, payoutRatio: null, tags: [],
});

/** « Ma watchlist »: price, day, 1 year, distance to the 200-day average, dividend yield; a click opens the sheet. */
export default function Watchlist({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [items, setItems] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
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
    fetchPricesBatch(syms.map((ticker) => ({ ticker }))).then((m) => live && setQuotes(m)).catch(() => {});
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
  const sheet = open ? rows.find((r) => r.w.symbol === open) : null;

  return (
    <section className={card} aria-label="Ma watchlist">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-[15px] font-semibold text-ink">Ma watchlist</h2>
          <p className="text-[13px] text-ink-muted">Les titres que tu suis sans les avoir · clique sur un titre pour sa fiche (cours, moyennes mobiles, risque)</p></div>
        {!adding && <button onClick={() => setAdding(true)} className="btn border border-line bg-bg-card text-[13px] font-medium text-ink hover:bg-bg-hover">+ Suivre un titre</button>}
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
        <div className="mt-2 overflow-x-auto">
          <table className="num w-full min-w-[720px] text-[13.5px]">
            <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="py-2 font-normal">Titre</th><th className="py-2 text-right font-normal">Cours</th>
              <th className="py-2 text-right font-normal" title="Depuis la clôture de la veille">Aujourd’hui</th>
              <th className="py-2 text-right font-normal" title="Cours d’aujourd’hui contre celui d’il y a un an (hors dividendes)">Sur 1 an</th>
              <th className="py-2 text-right font-normal" title="Écart entre le cours et sa moyenne des 200 dernières séances : au-dessus = tendance plutôt haussière">Par rapport à la MM200</th>
              <th className="py-2 text-right font-normal" title="Dividendes versés ces 12 derniers mois ÷ cours">Rendement</th><th className="w-8" />
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.w.symbol} className="cursor-pointer border-b border-line last:border-0 hover:bg-bg-hover/60" title={`Voir la fiche de ${r.w.name}`}
                  onClick={(e) => { if (!(e.target as HTMLElement).closest('button') && r.price) setOpen(r.w.symbol); }}>
                  <td className="py-2.5 pr-3"><div className="font-medium text-ink">{r.w.name}<WatchBadge signals={r.signals} /></div><div className="text-xs text-ink-muted">{r.w.symbol}{r.w.type ? ` · ${r.w.type}` : ''}</div></td>
                  <td className="text-right text-ink">{r.price ? eur(r.price) : '…'}</td>
                  <td className={`text-right ${tone(r.day)}`}>{pct(r.day, 2)}</td>
                  <td className={`text-right ${tone(r.yearPct)}`}>{pct(r.yearPct)}</td>
                  <td className="text-right text-ink-muted">{r.vsMm200 === null ? '—' : Math.abs(r.vsMm200) < 0.5 ? 'au même niveau' : `${r.vsMm200 > 0 ? 'au-dessus' : 'en dessous'} (${pct(r.vsMm200, 0)})`}</td>
                  <td className="text-right text-ink-muted">{r.yieldPct === null ? '—' : `${fr(r.yieldPct, 1)}\u00a0%`}</td>
                  <td className="pl-2 text-right"><button onClick={() => setItems(items.filter((i) => i.symbol !== r.w.symbol))} className="rounded p-1 text-ink-faint hover:bg-bg-hover hover:text-ink" title={`Ne plus suivre ${r.w.name}`} aria-label={`Ne plus suivre ${r.w.name}`}><X size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Cours Yahoo Finance, relus à l’ouverture de la page. Rendement et cours dans la devise du titre. Ni avis, ni conseil.</p>
        </div>
      )}
      {sheet && sheet.price && <LineSheetModal line={asLine(sheet.w, sheet.price)} dividend={null} state={state} set={set} accountName="Watchlist" isin={sheet.w.isin} peerStore={{ peers: sheet.w.peers ?? [], auto: !!sheet.w.peersAuto, save: (next) => setItems((all) => all.map((i) => (i.symbol === sheet.w.symbol ? { ...i, peers: next, peersAuto: true } : i))) }} subtitle={`Suivi depuis le ${sheet.w.added.split('-').reverse().join('/')} · cours ${eur(sheet.price)}`} onClose={() => setOpen(null)} />}
    </section>
  );
}
