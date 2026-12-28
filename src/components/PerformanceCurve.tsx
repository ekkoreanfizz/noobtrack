import Help from '@/components/analysis/Help';
import { dayMs, msDay, timeAxis } from '@/chartDates';
import { said } from '@/said';
import { chartTip } from '@/components/ChartTip';
import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerEnvelope, BrokerOrder, DividendPayment, Holding } from '@/types';
import { dailyPerformance, periodStart, rebase, type DailyCloses } from '@/dailyPerformance';
import { closesRange, tickersOf, watchLineCloses, type ClosesInfo } from '@/lineCloses';
import YearlyPerformance, { BENCHMARKS } from '@/components/YearlyPerformance';
import { dividendsOf } from '@/returnRate';
import { useLocalStorage } from '@/useLocalStorage';
import { useChartColors } from '@/theme';
import OldCloses from '@/components/OldCloses';
import Retry from '@/components/Retry';
import { useRetry } from '@/useRetry';
import TickerSearch from '@/components/TickerSearch';
import { eur, fr, niceTicks } from '@/format';

type Mode = 'perf' | 'value';
type PeriodKey = '1w' | '1m' | '6m' | 'ytd' | '1y' | '3y' | 'all';
const PERIODS: { key: PeriodKey; label: string; title: string }[] = [
  { key: '1w', label: '1 sem.', title: 'Les 7 derniers jours' }, { key: '1m', label: '1 mois', title: 'Le dernier mois' }, { key: '6m', label: '6 mois', title: 'Les 6 derniers mois' },
  { key: 'ytd', label: 'Cette année', title: 'Depuis le 1er janvier' }, { key: '1y', label: '1 an', title: 'La dernière année' }, { key: '3y', label: '3 ans', title: 'Les 3 dernières années' },
  { key: 'all', label: 'Tout', title: 'Depuis ton premier ordre noté dans l’appli' },
];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dayLabel = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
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
  const [info, setInfo] = useState<ClosesInfo | null>(null);
  const [error, setError] = useState<string | null>(null), again = useRetry();

  const tickers = useMemo(() => tickersOf(orders), [orders]);
  const range = closesRange(orders);
  const key = [...tickers, bench.symbol.toUpperCase(), range].join(',');

  useEffect(() => {
    if (!tickers.length) return;
    setError(null);
    return watchLineCloses(tickers, bench.symbol.toUpperCase(), range, { got: (c, i) => { setCloses(c); setInfo(i); }, failed: (e) => { setError(said(e)); setCloses(null); } });
  }, [key, again]); // eslint-disable-line react-hooks/exhaustive-deps

  const daily = useMemo(() => closes && dailyPerformance({
    orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })), closes,
    dividends: dividendsOf(orders, envelopes, dividends, true),
  }), [closes, orders, envelopes, dividends]);

  // A period longer than the history would draw the same curve as « Tout »: it is not offered.
  const firstDay = daily?.perf[0]?.date;
  const lastDay = daily?.perf.at(-1)?.date;
  const offered = PERIODS.filter((p) => p.key === 'all' || !firstDay || !lastDay || (periodStart(lastDay, p.key) ?? '') >= firstDay);
  const period = offered.some((p) => p.key === view[mode]) ? view[mode] : 'all';
  // A period longer than the history is « Depuis le début »: the first day's purchases count in it too.
  const start = lastDay ? periodStart(lastDay, period) : null, from = start && firstDay && start <= firstDay ? null : start;

  const perfView = useMemo(() => {
    if (!daily || !closes) return null;
    const pts = daily.perf.filter((p) => !from || p.date >= from);
    if (pts.length < 2) return null;
    const b = rebase(pts.map((p) => p.date), closes.get(bench.symbol.toUpperCase()));
    // « Depuis le début » counts from what was paid (fees included), like the year-by-year table.
    const i0 = from ? pts[0].index : 1;
    const rows = pts.map((p, i) => ({ date: p.date, t: dayMs(p.date), toi: +((p.index / i0 - 1) * 100).toFixed(2), bench: b[i] === null ? null : +b[i]!.toFixed(2), value: p.value }));
    const last = rows.at(-1)!;
    return { rows, toi: last.toi, bench: last.bench };
  }, [daily, closes, from, bench.symbol]);

  // The value of the lines really held each day (from the orders noted in the app), and the money put in so far.
  const valueView = useMemo(() => {
    if (!daily) return null;
    const held = daily.perf.slice(Math.max(0, daily.perf.findIndex((p) => p.value > 0)));
    const rows = held.filter((p) => !from || p.date >= from).map((p) => ({ date: p.date, t: dayMs(p.date), value: +p.value.toFixed(2), invested: +p.invested.toFixed(2) }));
    if (rows.length < 2) return null;
    const a = rows[0], b = rows.at(-1)!;
    const before = from ? a : { value: 0, invested: 0 }, added = b.invested - before.invested;
    return { rows, gain: b.value - before.value - added, added };
  }, [daily, from]);

  const preset = BENCHMARKS.find((b) => b.symbol === bench.symbol);
  const names = new Map(holdings.map((h) => [h.ticker.toUpperCase(), h.name]));
  const colorsOf = { toi: colors.brand, bench: colors.second };
  const pill = (on: boolean) => `rounded-full px-3 py-1 text-[12.5px] font-medium ${on ? 'bg-brand text-on-brand' : 'text-ink-muted hover:text-ink'}`;
  const group = 'flex gap-0.5 rounded-full bg-bg-hover p-[3px]';
  const box = 'mt-3 rounded-lg bg-bg-base p-4 text-[13px] text-ink-muted';
  const axis = { tick: { fill: colors.muted, fontSize: 12 }, axisLine: false, tickLine: false } as const;
  // From the two figures as they are shown, so that the three always add up.
  const gap = perfView && perfView.bench !== null ? (Math.round(perfView.toi * 10) - Math.round(perfView.bench * 10)) / 10 : null;
  const help = mode === 'perf'
    ? `Tes versements sont retirés du calcul, les frais et les dividendes notés dans l’appli sont compris. La courbe part de ton premier ordre noté. ${preset ? `${preset.label} : l’ETF ${preset.fund}, en euros, qui réinvestit ses dividendes.` : `${bench.label} : cours de Yahoo Finance, dans sa devise, sans ses dividendes.`}`
    : 'Chaque jour, les lignes que tu avais vraiment ce jour-là, au cours de clôture. La courbe part de ton premier ordre noté ; une ligne « déjà détenue » compte à sa valeur du jour où tu l’as ajoutée. Espèces et dividendes non compris.';
  const pickBench = (v: string) => {
    if (v === 'autre') { setPicking(true); return; }
    const b = BENCHMARKS.find((x) => x.symbol === v);
    if (b) setBench({ symbol: b.symbol, label: b.label });
    setPicking(false);
  };
  const Mark = ({ color, dashed }: { color: string; dashed?: boolean }) => <svg aria-hidden="true" width="20" height="8" className="mr-1.5 inline-block align-middle"><line x1="0" y1="4" x2="20" y2="4" stroke={color} strokeWidth="2.2" strokeDasharray={dashed ? '5 3' : undefined} /></svg>;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <h2 className="text-[15px] font-semibold text-ink">{title}<Help text={help} /></h2>
        <div className={group} role="radiogroup" aria-label="Afficher">
          {([['perf', 'En %', 'Ta performance, versements retirés et dividendes compris, comparée à un indice'], ['value', 'En €', 'La valeur de tes titres en euros jour après jour, avec l’argent que tu y as mis']] as const).map(([m, l, t]) => (
            <button key={m} role="radio" aria-checked={mode === m} title={t} onClick={() => setMode(m)} className={pill(mode === m)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="num flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] text-ink-muted">
          {mode === 'perf' ? (
            <>
              <span><Mark color={colorsOf.toi} />Toi <b className={`font-medium ${tone(perfView?.toi)}`}>{pctS(perfView?.toi)}</b></span>
              <span className="flex items-center"><Mark color={colorsOf.bench} dashed />
                <select aria-label="Comparer à" title="Changer ce à quoi tu te compares" value={preset ? bench.symbol : 'choisi'} onChange={(e) => pickBench(e.target.value)} className="-ml-1 mr-1.5 cursor-pointer rounded-md bg-transparent py-0.5 pl-1 text-ink [field-sizing:content] hover:bg-bg-hover">
                  {BENCHMARKS.map((b) => <option key={b.symbol} value={b.symbol}>{b.label}</option>)}
                  {!preset && <option value="choisi">{bench.label}</option>}
                  <option value="autre">Une action ou un autre indice…</option>
                </select>
                <b className="font-medium text-ink">{pctS(perfView?.bench)}</b></span>
              {gap !== null && <span title="Ta performance moins celle de l’indice, en points de pourcentage">écart <b className={`font-medium ${tone(gap)}`}>{gap >= 0 ? '+' : '−'}{fr(Math.abs(gap), 1)}{'\u00a0'}pt</b></span>}
            </>
          ) : (
            <>
              <span><Mark color={colorsOf.toi} />Valeur de tes titres <b className="font-medium text-ink">{valueView ? eur(valueView.rows.at(-1)!.value, 0) : '—'}</b></span>
              <span><Mark color={colorsOf.bench} dashed />Argent investi <b className="font-medium text-ink">{valueView ? eur(valueView.rows.at(-1)!.invested, 0) : '—'}</b></span>
              {valueView && <span title="Variation de la valeur de tes titres, moins l’argent que tu as ajouté (ou plus ce que tu as retiré en vendant)">gain <b className={`font-medium ${tone(valueView.gain)}`}>{signedEur(valueView.gain)}</b></span>}
            </>
          )}
        </div>
        <div className={group} role="radiogroup" aria-label="Période">
          {offered.map((p) => <button key={p.key} role="radio" aria-checked={period === p.key} title={p.title} onClick={() => setView({ ...view, [mode]: p.key })} className={pill(period === p.key)}>{p.label}</button>)}
        </div>
      </div>
      {picking && mode === 'perf' && <div className="mt-2 flex max-w-md items-center gap-3"><div className="flex-1"><TickerSearch autoFocus held={[]} onPick={(s) => { setBench({ symbol: s.symbol, label: s.name }); setPicking(false); }} /></div><button onClick={() => setPicking(false)} className="text-[13px] font-medium text-brand hover:underline">Fermer</button></div>}

      {!tickers.length ? <p className={box}>Enregistre tes lignes pour voir leur évolution.</p>
        : error ? <p className={box}>Historique des cours indisponible pour l’instant ({error}). Il faut une connexion internet. <Retry /></p>
        : !daily ? <p className="mt-3 text-[13px] text-ink-muted">Récupération de l’historique des cours…</p>
        : !(mode === 'perf' ? perfView : valueView) ? <p className={box}>Pas encore assez de jours de cotation depuis ton premier ordre pour tracer la courbe. Reviens dans quelques jours.</p>
        : (
          <div className="mt-3 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              {mode === 'perf' ? (
                <ComposedChart data={perfView!.rows} margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={colors.grid} vertical={false} />
                  <XAxis {...timeAxis(perfView!.rows[0].date, perfView!.rows.at(-1)!.date, 9)} {...axis} minTickGap={24} />
                  {(() => { const t = ticksOf(perfView!.rows.flatMap((r) => [r.toi, r.bench])); return <YAxis {...axis} width={58} ticks={t} domain={[t[0], t.at(-1)!]} tickFormatter={(v) => pctS(Number(v), stepDecimals(t))} />; })()}
                  <ReferenceLine y={0} stroke={colors.second} strokeOpacity={0.6} />
                  <Tooltip content={chartTip({ title: (d) => dayLabel(msDay(Number(d))), value: (v) => pctS(v, 2), total: (r) => <span className="text-ink-muted">Valeur des titres : <b className="text-ink">{eur(Number(r.value), 0)}</b></span> })} />
                  <Line dataKey="toi" name="Toi" stroke={colorsOf.toi} strokeWidth={2.4} dot={false} isAnimationActive={false} />
                  <Line dataKey="bench" name={bench.label} stroke={colorsOf.bench} strokeWidth={1.6} strokeDasharray="5 3" dot={false} connectNulls isAnimationActive={false} />
                </ComposedChart>
              ) : (
                <ComposedChart data={valueView!.rows} margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={colors.grid} vertical={false} />
                  <XAxis {...timeAxis(valueView!.rows[0].date, valueView!.rows.at(-1)!.date, 9)} {...axis} minTickGap={24} />
                  {(() => { const t = ticksOfEur(valueView!.rows.flatMap((r) => [r.value, r.invested])); return <YAxis {...axis} width={72} ticks={t} domain={[t[0], t.at(-1)!]} tickFormatter={(v) => eur(Number(v), 0)} />; })()}
                  <Tooltip content={chartTip({ title: (d) => dayLabel(msDay(Number(d))), value: (v) => eur(v, 0) })} />
                  <Area dataKey="value" name="Valeur de tes titres" stroke={colorsOf.toi} fill={colorsOf.toi} fillOpacity={0.08} strokeWidth={2.4} dot={false} isAnimationActive={false} />
                  <Line dataKey="invested" name="Argent investi" type="stepAfter" stroke={colorsOf.bench} strokeWidth={1.6} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      {mode === 'perf' && perfView && perfView.bench === null && <p className="mt-1 text-xs text-ink-muted">Pas de cours de {bench.label} au début de cette période : choisis une durée plus courte pour comparer.</p>}
      {daily && info?.old && <OldCloses info={info} className="mt-1 text-xs text-ink-muted" />}
      {daily && daily.missing.length > 0 && <p className="mt-1 text-xs text-ink-muted">Historique introuvable pour {daily.missing.map((t) => names.get(t) ?? t).join(', ')} : compté à son dernier prix d’achat.</p>}
      {mode === 'perf' && daily && closes && <YearlyPerformance perf={daily.perf} closes={closes.get(bench.symbol.toUpperCase())} label={bench.label} />}
    </div>
  );
}
