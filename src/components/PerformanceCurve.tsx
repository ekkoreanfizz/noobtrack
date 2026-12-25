import { chartTip } from '@/components/ChartTip';
import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerEnvelope, BrokerOrder, DividendPayment, Holding } from '@/types';
import { dailyPerformance, periodStart, rebase, type DailyCloses } from '@/dailyPerformance';
import { closesRange, fetchLineCloses, tickersOf } from '@/lineCloses';
import YearlyPerformance, { BENCHMARKS } from '@/components/YearlyPerformance';
import { dividendsOf } from '@/returnRate';
import { useLocalStorage } from '@/useLocalStorage';
import { useChartColors } from '@/theme';
import TickerSearch from '@/components/TickerSearch';
import { eur, fr, niceTicks } from '@/format';

type Mode = 'perf' | 'value';
type PeriodKey = '1m' | '3m' | '6m' | 'ytd' | '1y' | '3y' | 'all';
const PERIODS: Record<Mode, { key: PeriodKey; label: string; title: string }[]> = {
  perf: [
    { key: '1m', label: '1 mois', title: 'Le dernier mois' }, { key: '3m', label: '3 mois', title: 'Les 3 derniers mois' },
    { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' }, { key: '1y', label: '1 an', title: 'La dernière année' },
    { key: 'all', label: 'Depuis le début', title: 'Depuis ton premier ordre enregistré' },
  ],
  value: [
    { key: '1m', label: '1M', title: 'Le dernier mois' }, { key: '6m', label: '6M', title: 'Les 6 derniers mois' },
    { key: 'ytd', label: 'YTD', title: 'Depuis le 1er janvier' }, { key: '1y', label: '1A', title: 'La dernière année' },
    { key: 'all', label: 'Depuis le début', title: 'Depuis ton premier ordre enregistré' },
  ],
};
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dayLabel = (d: string, year = false) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}${year ? ` ${d.slice(0, 4)}` : ''}`;
const monthLabel = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(2, 4)}`;
const pctS = (v: number | null | undefined, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`);
const signedEur = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), 0)}`;
/** Round graduations for the values shown (0 included when crossed). */
const ticksOf = (vals: (number | null)[]) => { const v = vals.filter((x): x is number => typeof x === 'number'); return niceTicks(Math.min(0, ...v), Math.max(0, ...v), 5); };
const ticksOfEur = (vals: number[]) => niceTicks(Math.min(...vals), Math.max(...vals), 5);
const stepDecimals = (t: number[]) => (t.length > 1 && Math.abs(t[1] - t[0]) < 1 ? (Math.abs(t[1] - t[0]) < 0.5 ? 2 : 1) : 0);
const tone = (v: number | null | undefined) => (v === null || v === undefined ? 'text-ink' : v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');

/**
 * « Évolution » of the securities: either the performance (payments taken out, dividends in) day by day against an
 * index, or the value in euros of the lines held each day (from the orders noted) with the money put in. The year-by-year table follows from 2 years.
 */
export default function PerformanceCurve({ orders, holdings, title, envelopes, dividends }: { orders: BrokerOrder[]; holdings: Holding[]; title: string; envelopes: BrokerEnvelope[]; dividends: DividendPayment[] | undefined }) {
  const colors = useChartColors();
  // One object (this hook keeps objects, not bare strings): the view and the period chosen in each view.
  const [view, setView] = useLocalStorage<{ mode: Mode; perf: PeriodKey; value: PeriodKey }>('perf-curve', { mode: 'perf', perf: 'all', value: '1y' });
  const mode: Mode = view.mode === 'value' ? 'value' : 'perf';
  const setMode = (m: Mode) => setView({ ...view, mode: m });
  const [savedBench, setBench] = useLocalStorage<{ symbol: string; label: string }>('perf-benchmark', { symbol: BENCHMARKS[0].symbol, label: BENCHMARKS[0].label });
  // An index chosen before 1.9.20 becomes the fund that follows it.
  const bench = BENCHMARKS.find((b) => b.old === savedBench.symbol) ?? savedBench;
  const [picking, setPicking] = useState(false);
  const [closes, setCloses] = useState<Map<string, DailyCloses> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tickers = useMemo(() => tickersOf(orders), [orders]);
  const range = closesRange(orders);
  const key = [...tickers, bench.symbol.toUpperCase(), range].join(',');

  useEffect(() => {
    if (!tickers.length) return;
    let off = false;
    setError(null);
    fetchLineCloses(tickers, bench.symbol.toUpperCase(), range).then((c) => { if (!off) setCloses(c); })
      .catch((e) => { if (!off) { setError(e instanceof Error ? e.message : 'réseau indisponible'); setCloses(null); } });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const daily = useMemo(() => closes && dailyPerformance({
    orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })), closes,
    dividends: dividendsOf(orders, envelopes, dividends, true),
  }), [closes, orders, envelopes, dividends]);

  // The periods longer than the history are not offered (except the last one, to see everything).
  const firstDay = daily?.perf[0]?.date;
  const lastDay = daily?.perf.at(-1)?.date;
  const offered = PERIODS[mode].filter((p, i, all) => {
    if (!firstDay || !lastDay || p.key === 'all' || p.key === 'ytd' || i === all.length - 1) return true;
    return (periodStart(lastDay, p.key) ?? '') >= firstDay || i === 0;
  });
  const period = offered.some((p) => p.key === view[mode]) ? view[mode] : offered.at(-1)!.key;
  // A period longer than the history is « Depuis le début »: the first day's purchases count in it too.
  const start = lastDay ? periodStart(lastDay, period) : null, from = start && firstDay && start <= firstDay ? null : start;

  const perfView = useMemo(() => {
    if (!daily || !closes) return null;
    const pts = daily.perf.filter((p) => !from || p.date >= from);
    if (pts.length < 2) return null;
    const b = rebase(pts.map((p) => p.date), closes.get(bench.symbol.toUpperCase()));
    // « Depuis le début » counts from what was paid (fees included), like the year-by-year table.
    const i0 = from ? pts[0].index : 1;
    const rows = pts.map((p, i) => ({ date: p.date, toi: +((p.index / i0 - 1) * 100).toFixed(2), bench: b[i] === null ? null : +b[i]!.toFixed(2), value: p.value }));
    const last = rows.at(-1)!;
    return { rows, toi: last.toi, bench: last.bench };
  }, [daily, closes, from, bench.symbol]);

  // The value of the lines really held each day (from the orders noted in the app), and the money put in so far.
  const valueView = useMemo(() => {
    if (!daily) return null;
    const rows = daily.perf.filter((p) => !from || p.date >= from).map((p) => ({ date: p.date, value: +p.value.toFixed(2), invested: +p.invested.toFixed(2) }));
    if (rows.length < 2) return null;
    const a = rows[0], b = rows.at(-1)!;
    const before = from ? a : { value: 0, invested: 0 }, added = b.invested - before.invested;
    return { rows, gain: b.value - before.value - added, added };
  }, [daily, from]);

  const preset = BENCHMARKS.find((b) => b.symbol === bench.symbol);
  const names = new Map(holdings.map((h) => [h.ticker.toUpperCase(), h.name]));
  const longSpan = (rows: { date: string }[]) => rows.length > 1 && rows[0].date.slice(0, 4) !== rows.at(-1)!.date.slice(0, 4) && rows.length > 260;
  const tab = (on: boolean) => `rounded-md border px-2.5 py-0.5 ${on ? 'border-line bg-bg-hover font-semibold text-ink' : 'border-line text-ink-muted hover:text-ink'}`;
  const tile = 'rounded-lg bg-bg-hover px-3.5 py-2.5';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <div className="flex gap-1 text-[13px]" role="radiogroup" aria-label="Afficher">
          {([['perf', 'Performance en %', 'Ta performance, versements retirés et dividendes compris, comparée à un indice'], ['value', 'Valeur en €', 'La valeur de tes titres en euros jour après jour, avec l’argent que tu y as mis']] as const).map(([m, l, t]) => (
            <button key={m} role="radio" aria-checked={mode === m} title={t} onClick={() => setMode(m)} className={`rounded-md px-2.5 py-1 ${mode === m ? 'bg-bg-hover font-medium text-ink' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
          ))}
        </div>
      </div>
      {mode === 'perf' && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]" role="radiogroup" aria-label="Comparer à">
            <span className="text-ink-muted">Comparer à :</span>
            {BENCHMARKS.map((b) => (
              <button key={b.symbol} role="radio" aria-checked={bench.symbol === b.symbol} onClick={() => setBench({ symbol: b.symbol, label: b.label })}
                className={`rounded-md border px-2 py-0.5 ${bench.symbol === b.symbol ? 'border-brand bg-brand-glow font-medium text-ink' : 'border-line text-ink-muted hover:text-ink'}`}>{b.label}</button>
            ))}
            {!preset && <span className="rounded-md border border-brand bg-brand-glow px-2 py-0.5 font-medium text-ink">{bench.label}</span>}
            <button onClick={() => setPicking((v) => !v)} className="font-semibold text-brand hover:underline">{picking ? 'Fermer' : '+ Une action ou un indice'}</button>
          </div>
          {picking && <div className="mt-2 max-w-md"><TickerSearch autoFocus held={[]} onPick={(s) => { setBench({ symbol: s.symbol, label: s.name }); setPicking(false); }} /></div>}
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5 text-[13px]" role="radiogroup" aria-label="Période">
        {offered.map((p) => <button key={p.key} role="radio" aria-checked={period === p.key} title={p.title} onClick={() => setView({ ...view, [mode]: p.key })} className={tab(period === p.key)}>{p.label}</button>)}
      </div>

      {!tickers.length ? (
        <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Enregistre tes lignes pour voir leur évolution.</p>
      ) : error ? (
        <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Historique des cours indisponible pour l’instant ({error}). Il faut une connexion internet : réessaie plus tard.</p>
      ) : !daily ? (
        <p className="mt-3 text-[13px] text-ink-muted">Récupération de l’historique des cours…</p>
      ) : mode === 'perf' ? (
        !perfView ? (
          <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Pas encore assez de jours de cotation depuis ton premier ordre pour tracer la courbe. Reviens dans quelques jours.</p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className={tile}><div className="text-[12.5px] text-ink-muted">Ton compte</div><div className={`num text-[18px] font-semibold ${tone(perfView.toi)}`}>{pctS(perfView.toi)}</div></div>
              <div className={tile}><div className="truncate text-[12.5px] text-ink-muted">{bench.label}</div><div className="num text-[18px] font-semibold text-ink">{pctS(perfView.bench)}</div></div>
              <div className={tile} title="Ta performance moins celle de l’indice, en points de pourcentage"><div className="text-[12.5px] text-ink-muted">Écart</div>
                <div className={`num text-[18px] font-semibold ${tone(perfView.bench === null ? null : perfView.toi - perfView.bench)}`}>{perfView.bench === null ? '—' : `${perfView.toi - perfView.bench >= 0 ? '+' : '−'}${fr(Math.abs(perfView.toi - perfView.bench), 1)}\u00a0pt`}</div></div>
            </div>
            <div className="mt-3 h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={perfView.rows} margin={{ top: 8, right: 18, bottom: 0, left: -4 }}>
                  <CartesianGrid stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={40} tickFormatter={(d) => (longSpan(perfView.rows) ? monthLabel(String(d)) : dayLabel(String(d)))} />
                  {(() => { const t = ticksOf(perfView.rows.flatMap((r) => [r.toi, r.bench])); return <YAxis tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={62} ticks={t} domain={[t[0], t.at(-1)!]} tickFormatter={(v) => pctS(Number(v), stepDecimals(t))} />; })()}
                  <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => pctS(v, 2), total: (r) => <span className="text-ink-muted">Valeur des titres : <b className="text-ink">{eur(Number(r.value), 0)}</b></span> })} />
                  <Line dataKey="toi" name="Ton compte" stroke={colors.brand} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line dataKey="bench" name={bench.label} stroke={colors.second} strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex gap-4 text-xs text-ink-muted"><span><span className="mr-1 inline-block h-0.5 w-3 align-middle" style={{ background: colors.brand }} />Ton compte</span><span><span className="mr-1 inline-block w-3 border-t border-dashed align-middle" style={{ borderColor: colors.second }} />{bench.label}</span></div>
            <p className="mt-2 text-xs text-ink-muted">Versements retirés du calcul · frais inclus · dividendes notés dans l’appli compris. {preset ? `${preset.label} : l’ETF ${preset.fund}, en euros, qui réinvestit ses dividendes.` : `${bench.label} : cours de Yahoo Finance, dans sa devise, sans ses dividendes.`}{perfView.bench === null ? ` Pas de cours de ${bench.label} au début de cette période : choisis une durée plus courte pour comparer.` : ''} La courbe part de ton premier ordre enregistré.</p>
          </>
        )
      ) : !valueView ? (
        <p className="mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted">Pas encore assez de jours de cotation depuis ton premier ordre pour tracer la courbe. Reviens dans quelques jours.</p>
      ) : (
        <>
          <div className="mt-3 text-[15px]" title="Variation de la valeur de tes titres moins l’argent que tu as ajouté (ou plus ce que tu as retiré en vendant)">
            <span className={`num font-semibold ${tone(valueView.gain)}`}>{signedEur(valueView.gain)}</span> <span className="text-ink-muted">{valueView.gain >= 0 ? 'gagnés' : 'perdus'} sur la période, hors argent ajouté{Math.abs(valueView.added) >= 1 ? ` · ${valueView.added >= 0 ? 'tu as ajouté' : 'tu as retiré'} ${eur(Math.abs(valueView.added), 0)}` : ''}</span>
          </div>
          <div className="mt-2 h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={valueView.rows} margin={{ top: 8, right: 18, bottom: 0, left: 4 }}>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={40} tickFormatter={(d) => (longSpan(valueView.rows) ? monthLabel(String(d)) : dayLabel(String(d)))} />
                {(() => { const t = ticksOfEur(valueView.rows.flatMap((r) => [r.value, r.invested])); return <YAxis tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={72} ticks={t} domain={[t[0], t.at(-1)!]} tickFormatter={(v) => eur(Number(v), 0)} />; })()}
                <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => eur(v, 0) })} />
                <Area dataKey="value" name="Valeur de tes titres" stroke={colors.brand} fill={colors.brand} fillOpacity={0.08} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line dataKey="invested" name="Argent investi" type="stepAfter" stroke={colors.second} strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex gap-4 text-xs text-ink-muted"><span><span className="mr-1 inline-block h-0.5 w-3 align-middle" style={{ background: colors.brand }} />Valeur de tes titres</span><span><span className="mr-1 inline-block w-3 border-t border-dashed align-middle" style={{ borderColor: colors.second }} />Argent investi (achats moins ventes)</span></div>
          <p className="mt-2 text-xs text-ink-muted">D’après les achats et ventes notés dans l’appli : chaque jour, les lignes que tu avais vraiment ce jour-là, au cours de clôture. La courbe part de ton premier ordre enregistré ; une ligne entrée comme « déjà détenue » compte à sa valeur du jour où tu l’as ajoutée. Espèces et dividendes non compris.</p>
        </>
      )}
      {daily && daily.missing.length > 0 && <p className="mt-1 text-xs text-ink-muted">Historique introuvable pour {daily.missing.map((t) => names.get(t) ?? t).join(', ')} : compté à son dernier prix d’achat.</p>}
      {mode === 'perf' && daily && closes && <YearlyPerformance perf={daily.perf} closes={closes.get(bench.symbol.toUpperCase())} label={bench.label} />}
    </div>
  );
}
