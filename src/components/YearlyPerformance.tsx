import { useEffect, useMemo, useState } from 'react';
import type { BrokerOrder, Holding } from '@/types';
import { benchmarkYears, cumulate, yearlyPerformance, type Closes } from '@/performance';
import { fr } from '@/format';

/** Yahoo symbols of the comparison indices (prices in their own currency, dividends not included). */
export const BENCHMARKS = [
  { symbol: 'CW8.PA', label: 'MSCI World', note: 'via l’ETF Amundi MSCI World (CW8), en euros' },
  { symbol: '^GSPC', label: 'S&P 500', note: 'indice en dollars, hors dividendes' },
  { symbol: '^FCHI', label: 'CAC 40', note: 'indice hors dividendes' },
  { symbol: '^STOXX50E', label: 'Euro Stoxx 50', note: 'indice hors dividendes' },
  { symbol: '^NDX', label: 'Nasdaq 100', note: 'indice en dollars, hors dividendes' },
];

const pctS = (v: number | null | undefined, sign = true) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${sign && v > 0 ? '+' : ''}${fr(v, 1)} %`);

/** Month-end closes from /api/benchmark-history rows ({ date, KEY: close }). */
function toCloses(rows: { date: string; [k: string]: string | number | null }[]): Map<string, Closes> {
  const out = new Map<string, Closes>();
  for (const r of rows) {
    const m = String(r.date).slice(0, 7);
    for (const [k, v] of Object.entries(r)) {
      if (k === 'date' || typeof v !== 'number') continue;
      if (!out.has(k)) out.set(k, new Map());
      out.get(k)!.set(m, v);
    }
  }
  return out;
}

/**
 * Performance year by year, under the daily curve: shown only once there are 2 years or more
 * (with a single year, it repeats the curve).
 */
export default function YearlyPerformance({ orders, holdings, bench }: { orders: BrokerOrder[]; holdings: Holding[]; bench: { symbol: string; label: string } }) {
  const [closes, setCloses] = useState<Map<string, Closes> | null>(null);

  const tickers = useMemo(() => [...new Set(orders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA').map((o) => o.ticker.toUpperCase()))], [orders]);
  const usd = useMemo(() => new Set(holdings.filter((h) => h.currency === 'USD').map((h) => h.ticker.toUpperCase())), [holdings]);
  const key = [...tickers, bench.symbol, usd.size ? 'EURUSD=X' : ''].join(',');
  const firstYear = orders.length ? Math.min(...orders.map((o) => Number(o.date.slice(0, 4)))) : new Date().getFullYear();
  const enough = firstYear < new Date().getFullYear();

  useEffect(() => {
    if (!tickers.length || !enough) return;
    let off = false;
    fetch('/api/benchmark-history', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presets: [], tickers: key.split(',').filter(Boolean), range: 'max', interval: '1mo' }),
    }).then((r) => r.json()).then((j) => {
      if (off) return;
      if (!Array.isArray(j?.benchmarks)) throw new Error(j?.error ?? 'réponse inattendue');
      setCloses(toCloses(j.benchmarks));
    }).catch(() => { if (!off) setCloses(null); });
    return () => { off = true; };
  }, [key, enough]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    if (!closes) return null;
    const live = new Map(holdings.map((h) => [h.ticker.toUpperCase(), h.price]));
    const perf = yearlyPerformance({
      orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })),
      closes, usdTickers: usd, eurusd: closes.get('EURUSD=X'), livePrices: live,
    });
    const b = perf.firstMonth && closes.get(bench.symbol.toUpperCase()) ? benchmarkYears(closes.get(bench.symbol.toUpperCase())!, perf.years, perf.firstMonth) : perf.years.map(() => null);
    const bc = cumulate(b);
    return perf.years.map((y, i) => ({ year: String(y.year), toi: +y.pct.toFixed(2), toiCumul: +y.cumulativePct.toFixed(2), bench: b[i] === null ? null : +b[i]!.toFixed(2), benchCumul: bc[i] === null ? null : +bc[i]!.toFixed(2), partial: y.partialFrom }));
  }, [closes, orders, holdings, usd, bench.symbol]);

  if (!enough || !rows || rows.length < 2) return null;
  return (
    <div className="mt-4">
      <h3 className="text-[13.5px] font-semibold text-ink">Année par année</h3>
      <table className="num mt-1 w-full text-[13px]">
        <thead className="text-ink-muted"><tr><th className="py-1 text-left font-normal">Année</th><th className="text-right font-normal">Ton compte</th><th className="text-right font-normal">{bench.label}</th><th className="text-right font-normal">Écart</th><th className="hidden text-right font-normal sm:table-cell">Ton compte, cumulé</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.year} className="border-t border-line">
              <td className="py-1.5 text-ink">{r.year}{r.partial ? <span className="text-ink-muted"> (depuis {['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][Number(r.partial.slice(5)) - 1]})</span> : ''}{r.year === String(new Date().getFullYear()) ? <span className="text-ink-muted"> (en cours)</span> : ''}</td>
              <td className={`whitespace-nowrap pl-2 text-right ${r.toi >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pctS(r.toi)}</td>
              <td className="whitespace-nowrap pl-2 text-right text-ink-muted">{pctS(r.bench)}</td>
              <td className="whitespace-nowrap pl-2 text-right text-ink">{r.bench === null ? '—' : pctS(r.toi - r.bench)}</td>
              <td className="hidden whitespace-nowrap text-right text-ink sm:table-cell">{pctS(r.toiCumul)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
