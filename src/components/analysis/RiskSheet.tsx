import { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { eur, fr } from '@/format';
import { sma200w, bigMoves, fetchCandles, maxDrawdown, range52, readingAt, riskOf, RISK_HINT, sma, versusFund, type Candle } from '@/priceStats';
import TechReading from '@/components/analysis/TechReading';
import Peers from '@/components/analysis/Peers';
import { useDaily } from '@/useDaily';
import { useLocalStorage } from '@/useLocalStorage';
import { dayLabel, pctS, RISK_CLS, toneOf } from '@/components/analysis/fmt';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';
const SPANS = [{ days: 126, label: '6 mois' }, { days: 252, label: '1 an' }, { days: 1260, label: '5 ans' }];
const pill = (on: boolean) => `rounded-lg border px-2.5 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;

/** « Cours et risque » of a line: 52 weeks, risk, the same money in an ETF World, 6-month chart, technical reading, peers. */
export default function RiskSheet({ line, state, set }: { line: LineDividend; state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const cc = useChartColors();
  const [pts, setPts] = useState<Candle[] | null>(null);
  const [err, setErr] = useState(false);
  const [world, setWorld] = useState<{ date: string; close: number }[] | null>(null);
  const orders = useMemo(() => state.brokerOrders.filter((o) => o.ticker === line.ticker && o.envelopeId === line.envelopeId && (o.side === 'buy' || o.side === 'sell')), [state.brokerOrders, line.ticker, line.envelopeId]);
  // The symbol Yahoo answered for the day's quote (with its market suffix), else the line's ticker.
  const symbol = useDaily(state)?.get(line.key)?.symbol ?? line.ticker;
  const first = orders.map((o) => o.date).sort()[0] ?? null;
  const [span, setSpan] = useLocalStorage<number>('noobtrack-fiche-periode', 126);
  const [show200, setShow200] = useLocalStorage<boolean>('noobtrack-fiche-mm200s', false);
  const days = SPANS.find((x) => x.days === span)?.days ?? 126;

  useEffect(() => {
    let live = true;
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (!live) return; if (x && 'points' in x && x.points.length) setPts(x.points); else setErr(true); }).catch(() => live && setErr(true));
    if (first) {
      const years = (Date.now() - new Date(`${first}T12:00:00`).getTime()) / (365.25 * 864e5);
      const range = years < 0.9 ? '1y' : years < 1.9 ? '2y' : years < 4.9 ? '5y' : 'max';
      fetch('/api/benchmark-history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ range, presets: ['WORLD'] }) })
        .then((r) => r.json()).then((j) => { if (live) setWorld((j.benchmarks ?? []).filter((b: { WORLD?: number | null }) => typeof b.WORLD === 'number').map((b: { date: string; WORLD: number }) => ({ date: String(b.date).slice(0, 10), close: b.WORLD }))); })
        .catch(() => live && setWorld([]));
    }
    return () => { live = false; };
  }, [symbol, first]);

  const r52 = pts ? range52(pts) : null;
  const dd = pts ? maxDrawdown(pts) : null;
  const risk = pts ? riskOf(pts) : null;
  const vs = world && world.length > 1 ? versusFund(orders.map((o) => ({ date: o.date, side: o.side, qty: o.qty, amount: o.qty * o.price + (o.side === 'buy' ? o.fees + o.ttf : 0) })), line.value, world) : null;
  const shownPts = pts ? pts.slice(-days) : [];
  const offset = pts ? pts.length - shownPts.length : 0;
  const m20 = useMemo(() => (pts ? sma(pts, 20) : []), [pts]), m50 = useMemo(() => (pts ? sma(pts, 50) : []), [pts]);
  const m200w = useMemo(() => (pts ? sma200w(pts) : []), [pts]);
  const has200 = m200w.some((v) => v !== null);
  // Over 5 years the short averages hide the price: only the price (and the 200-week one if asked).
  const short = days <= 252;
  const data = shownPts.map((p, i) => ({ date: p.date, close: p.close, m20: short ? m20[offset + i] : null, m50: short ? m50[offset + i] : null, m200w: show200 ? m200w[offset + i] : null }));
  // Big moves and the technical reading: always the last 6 months.
  const sixFrom = pts ? pts.length - 126 : 0;
  const allMoves = pts ? bigMoves(pts).filter((m) => m.index >= sixFrom) : [];
  const moves = short ? allMoves.filter((m) => m.index >= offset) : [];
  const last = allMoves[allMoves.length - 1];
  const spanLabel = SPANS.find((x) => x.days === days)!.label;
  const lastM200 = m200w[m200w.length - 1];
  const reading = pts && last ? readingAt(pts, last.index) : null;
  const ccyNote = line.toEur === 1 ? '' : ' (devise de cotation)';

  return (
    <>
      {err && <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible).</p>}
      {!pts && !err && <p className="text-[13px] text-ink-muted">Lecture de l’historique des cours…</p>}
      {pts && (
        <div className="flex flex-col gap-3">
          <div className="num grid gap-3 sm:grid-cols-3">
            <div className={tile} title="Plus haut et plus bas cours de clôture des 52 dernières semaines">
              <div className="text-xs text-ink-muted">Sur 52 semaines{ccyNote}</div>
              {r52 && <>
                <div className="mt-0.5 text-[20px] font-semibold text-ink">{r52.fromHigh > -0.05 ? 'Au plus haut' : pctS(r52.fromHigh)} {r52.fromHigh <= -0.05 && <span className="text-xs font-normal text-ink-muted">sous son plus haut</span>}</div>
                <div className="relative mt-3 h-2 rounded bg-gradient-to-r from-accent-red/20 via-bg-hover to-gain/20"><i className="absolute -top-1 h-4 w-1 rounded bg-ink" style={{ left: `calc(${r52.position * 100}% - 2px)` }} /></div>
                <div className="mt-1 flex justify-between text-xs text-ink-muted"><span>plus bas {fr(r52.low, 2)}</span><span>plus haut {fr(r52.high, 2)}</span></div>
              </>}
            </div>
            <div className={tile} title={RISK_HINT}>
              <div className="text-xs text-ink-muted">Risque sur 1 an</div>
              {risk ? <div className="mt-1"><span className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${RISK_CLS[risk.label]}`}>{risk.label}</span></div> : <div className="mt-1 text-ink-faint">—</div>}
              {dd && <div className="mt-2 text-xs text-ink-muted">Pire baisse sur 1 an : <b className="text-accent-red">{pctS(dd.pct)}</b> ({dayLabel(dd.from)} → {dayLabel(dd.to)})</div>}
              {risk && <div className="text-xs text-ink-muted">Bouge en moyenne de ±{fr(risk.avgMove, 1)}&nbsp;% par jour</div>}
            </div>
            <div className={tile} title="Chaque achat (et vente) de cette ligne rejoué sur un ETF MSCI World (Amundi, CW8) au cours de clôture du même jour. Pour une ligne entrée comme « déjà détenue », la date est celle de la saisie, pas celle de ton vrai achat.">
              <div className="text-xs text-ink-muted">Depuis ton achat{first ? ` (${dayLabel(first, true)})` : ''}</div>
              {vs ? <>
                <div className="mt-0.5 flex gap-5"><div><div className="text-xs text-ink-muted">{line.name.length > 18 ? 'Ta ligne' : line.name}</div><div className={`text-[20px] font-semibold ${toneOf(vs.line)}`}>{pctS(vs.line)}</div></div>
                  <div><div className="text-xs text-ink-muted">ETF MSCI World</div><div className={`text-[20px] font-semibold ${toneOf(vs.fund)}`}>{pctS(vs.fund)}</div></div></div>
                <div className="mt-1 text-xs text-ink-muted">Même argent, mêmes dates : ≈ <b className="text-ink">{eur(Math.abs(vs.diff), 0)}</b> de {vs.diff >= 0 ? 'plus' : 'moins'} avec l’ETF</div>
              </> : <div className="mt-1 text-[13px] text-ink-faint">{world === null && first ? 'Lecture…' : 'Pas d’achat enregistré à comparer.'}</div>}
            </div>
          </div>

          <div className={tile}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-[15px] font-semibold text-ink">Cours sur {spanLabel}{ccyNote}</h3>
              <div className="flex flex-wrap gap-1.5">
                <div className="flex gap-1" role="group" aria-label="Période du graphique">
                  {SPANS.map((x) => <button key={x.days} type="button" aria-pressed={days === x.days} onClick={() => setSpan(x.days)} className={pill(days === x.days)}>{x.label}</button>)}
                </div>
                <button type="button" aria-pressed={show200} onClick={() => setShow200(!show200)} className={pill(show200)}
                  title="Moyenne mobile 200 semaines : la moyenne des cours de clôture des 200 dernières semaines (près de 4 ans). Elle montre la tendance de fond.">MM200 semaines</button>
              </div>
            </div>
            <div className="mt-1 text-xs text-ink-muted"><span style={{ color: cc.text }}>━</span> cours{short && <> · <span className="text-accent-blue">━</span> moyenne 20 jours · <span className="text-accent-amber">━</span> moyenne 50 jours · ● gros mouvement</>}{show200 && <> · <span className="text-accent-violet">━</span> moyenne 200 semaines</>}
              {show200 && (has200 && typeof lastM200 === 'number'
                ? <span className="text-ink"> · cours {pts ? `${pts[pts.length - 1].close >= lastM200 ? 'au-dessus' : 'en dessous'} de sa MM200 semaines (${fr(lastM200, 2)})` : ''}</span>
                : <span className="text-accent-amber"> · pas assez d’historique : il faut près de 4 ans de cours</span>)}
            </div>
            <div className="mt-2 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={cc.grid} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={(d: string) => (days > 252 ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : dayLabel(d))} minTickGap={50} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: cc.muted, fontSize: 11 }} domain={['auto', 'auto']} width={48} axisLine={false} tickLine={false} tickFormatter={(v: number) => fr(v, 0)} />
                  <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 2), name: (k) => (k === 'close' ? 'Cours' : k === 'm20' ? 'Moyenne 20 jours' : k === 'm50' ? 'Moyenne 50 jours' : 'Moyenne 200 semaines') })} />
                  {show200 && <Line dataKey="m200w" stroke="rgb(var(--accent-violet))" strokeWidth={1.75} dot={false} isAnimationActive={false} connectNulls={false} />}
                  <Line dataKey="m50" stroke="rgb(var(--accent-amber))" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  <Line dataKey="m20" stroke="rgb(var(--accent-blue))" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  <Line dataKey="close" stroke={cc.text} strokeWidth={2} dot={false} isAnimationActive={false} />
                  {moves.map((m) => <ReferenceDot key={m.index} x={pts[m.index].date} y={pts[m.index].close} r={5} fill={m.pct < 0 ? cc.loss : cc.gain} stroke={cc.bg} strokeWidth={2} />)}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            {reading ? <TechReading r={reading} /> : <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-muted">Pas de gros mouvement ces 6 derniers mois (au moins 3 % en une séance et deux fois le mouvement habituel) : pas de lecture technique à faire.</p>}
          </div>
          <Peers line={line} own={pts} symbol={symbol} state={state} set={set} />
        </div>
      )}
    </>
  );
}
