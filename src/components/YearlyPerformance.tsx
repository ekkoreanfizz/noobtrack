import { useEffect, useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerOrder, Holding } from '@/types';
import { benchmarkYears, cumulate, yearlyPerformance, type Closes } from '@/performance';
import { useLocalStorage } from '@/useLocalStorage';
import { useChartColors } from '@/theme';
import TickerSearch from '@/components/TickerSearch';
import { fr } from '@/format';

/** Yahoo symbols of the comparison indices (prices in their own currency, dividends not included). */
const BENCHMARKS = [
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

export default function YearlyPerformance({ orders, holdings, title }: { orders: BrokerOrder[]; holdings: Holding[]; title: string }) {
  const colors = useChartColors();
  const [bench, setBench] = useLocalStorage<{ symbol: string; label: string }>('perf-benchmark', { symbol: BENCHMARKS[0].symbol, label: BENCHMARKS[0].label });
  const [picking, setPicking] = useState(false);
  const [closes, setCloses] = useState<Map<string, Closes> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tickers = useMemo(() => [...new Set(orders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA').map((o) => o.ticker.toUpperCase()))], [orders]);
  const usd = useMemo(() => new Set(holdings.filter((h) => h.currency === 'USD').map((h) => h.ticker.toUpperCase())), [holdings]);
  const key = [...tickers, bench.symbol, usd.size ? 'EURUSD=X' : ''].join(',');

  useEffect(() => {
    if (!tickers.length) return;
    let off = false;
    setError(null);
    fetch('/api/benchmark-history', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presets: [], tickers: key.split(',').filter(Boolean), range: 'max', interval: '1mo' }),
    }).then((r) => r.json()).then((j) => {
      if (off) return;
      if (!Array.isArray(j?.benchmarks)) throw new Error(j?.error ?? 'réponse inattendue');
      setCloses(toCloses(j.benchmarks));
    }).catch((e) => { if (!off) { setError(e instanceof Error ? e.message : 'réseau indisponible'); setCloses(null); } });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo(() => {
    if (!closes) return null;
    const live = new Map(holdings.map((h) => [h.ticker.toUpperCase(), h.price]));
    const perf = yearlyPerformance({
      orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })),
      closes, usdTickers: usd, eurusd: closes.get('EURUSD=X'), livePrices: live,
    });
    const b = perf.firstMonth && closes.get(bench.symbol.toUpperCase()) ? benchmarkYears(closes.get(bench.symbol.toUpperCase())!, perf.years, perf.firstMonth) : perf.years.map(() => null);
    const bc = cumulate(b);
    return { perf, rows: perf.years.map((y, i) => ({ year: String(y.year), toi: +y.pct.toFixed(2), toiCumul: +y.cumulativePct.toFixed(2), bench: b[i] === null ? null : +b[i]!.toFixed(2), benchCumul: bc[i] === null ? null : +bc[i]!.toFixed(2), partial: y.partialFrom })) };
  }, [closes, orders, holdings, usd, bench.symbol]);

  const preset = BENCHMARKS.find((b) => b.symbol === bench.symbol);
  const names = new Map(holdings.map((h) => [h.ticker.toUpperCase(), h.name]));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <span className="text-[12.5px] text-ink-muted">Versements retirés du calcul · frais inclus · hors dividendes</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]" role="radiogroup" aria-label="Comparer à">
        <span className="text-ink-muted">Comparer à :</span>
        {BENCHMARKS.map((b) => (
          <button key={b.symbol} role="radio" aria-checked={bench.symbol === b.symbol} onClick={() => setBench({ symbol: b.symbol, label: b.label })}
            className={`rounded-md border px-2 py-0.5 ${bench.symbol === b.symbol ? 'border-brand bg-brand-glow font-medium text-ink' : 'border-line text-ink-muted hover:text-ink'}`}>{b.label}</button>
        ))}
        {!preset && <span className="rounded-md border border-brand bg-brand-glow px-2 py-0.5 font-medium text-ink">{bench.label}</span>}
        <button onClick={() => setPicking((v) => !v)} className="font-semibold text-brand hover:underline">{picking ? 'Fermer' : '+ Une action ou un indice'}</button>
      </div>
      {picking && (
        <div className="mt-2 max-w-md">
          <TickerSearch autoFocus held={[]} onPick={(s) => { setBench({ symbol: s.symbol, label: s.name }); setPicking(false); }} />
        </div>
      )}

      {!tickers.length ? (
        <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Enregistre tes lignes pour voir leur performance année par année.</p>
      ) : error ? (
        <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Historique des cours indisponible pour l’instant ({error}). Il faut une connexion internet : réessaie plus tard.</p>
      ) : !result ? (
        <p className="mt-3 text-[13px] text-ink-muted">Récupération de l’historique des cours…</p>
      ) : (
        <>
          <div className="mt-3 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={result.rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="year" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} %`} />
                <Tooltip formatter={(v, n) => [pctS(typeof v === 'number' ? v : null), String(n)]} contentStyle={{ background: colors.tooltipBg, border: `1px solid ${colors.tooltipBorder}`, borderRadius: 8, fontSize: 13, color: colors.text }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="toi" name="Toi" fill="rgb(var(--brand))" radius={[3, 3, 0, 0]} maxBarSize={44} />
                <Bar dataKey="bench" name={bench.label} fill="rgb(var(--second))" radius={[3, 3, 0, 0]} maxBarSize={44} />
                <Line dataKey="toiCumul" name="Toi, cumulé" stroke="rgb(var(--brand))" strokeWidth={2} dot={{ r: 3 }} />
                <Line dataKey="benchCumul" name={`${bench.label}, cumulé`} stroke="rgb(var(--second))" strokeDasharray="4 4" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <table className="num mt-3 w-full text-[13px]">
            <thead className="text-ink-muted"><tr><th className="py-1 text-left font-normal">Année</th><th className="text-right font-normal">Toi</th><th className="text-right font-normal">{bench.label}</th><th className="text-right font-normal">Écart</th><th className="hidden text-right font-normal sm:table-cell">Toi, cumulé</th></tr></thead>
            <tbody>
              {result.rows.map((r) => (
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
          <p className="mt-2 text-xs text-ink-muted">
            {preset ? `${preset.label} : ${preset.note}. ` : `${bench.label} : cours de Yahoo Finance, hors dividendes. `}
            {result.perf.missing.length > 0 && `Historique introuvable pour ${result.perf.missing.length > 3 ? `${result.perf.missing.length} lignes` : result.perf.missing.map((t) => names.get(t) ?? t).join(', ')} : compté à son dernier prix connu (connexion internet nécessaire).`}
          </p>
        </>
      )}
    </div>
  );
}
