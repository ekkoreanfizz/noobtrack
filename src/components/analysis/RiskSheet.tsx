import Loading from '@/components/Loading';
import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { eur, fr } from '@/format';
import { bigMoves, fetchCandles, maxDrawdown, range52, readingAt, riskOf, versusFund, type Candle } from '@/priceStats';
import PriceNow from '@/components/analysis/PriceNow';
import TechReading from '@/components/analysis/TechReading';
import Peers, { type PeerStore } from '@/components/analysis/Peers';
import { useDaily } from '@/useDaily';
import PriceChart from '@/components/analysis/PriceChart';
import RsiCard from '@/components/analysis/RsiCard';
import { dayLabel, pctS, RISK_CLS, toneOf } from '@/components/analysis/fmt';
import { recordGap } from '@/chartPatterns';
import type { Valuation } from '@/useValuation';
import type { Verdict } from '@/glance';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';

/** « Cours et risque » of a line: 52 weeks, risk, the same money in an ETF World, mood (RSI 10 days), chart with its figures, technical reading, peers. */
export default function RiskSheet({ line, state, set, peerStore, valuation, verdict }: { line: LineDividend; state: AppState; set: (fn: (p: AppState) => AppState) => void; peerStore?: PeerStore; valuation?: Valuation; verdict?: Verdict }) {
  const [pts, setPts] = useState<Candle[] | null>(null), [ccy, setCcy] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [world, setWorld] = useState<{ date: string; close: number }[] | null>(null);
  const orders = useMemo(() => state.brokerOrders.filter((o) => o.ticker === line.ticker && o.envelopeId === line.envelopeId && (o.side === 'buy' || o.side === 'sell')), [state.brokerOrders, line.ticker, line.envelopeId]);
  // The symbol Yahoo answered for the day's quote (with its market suffix), else the line's ticker.
  const symbol = useDaily(state)?.get(line.key)?.symbol ?? line.ticker;
  const first = orders.map((o) => o.date).sort()[0] ?? null;

  useEffect(() => {
    let live = true;
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (!live) return; if (x && 'points' in x && x.points.length) { setPts(x.points); setCcy(x.currency); } else setErr(true); }).catch(() => live && setErr(true));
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
  const rec = pts ? recordGap(pts) : null;
  const since = pts?.[0]?.date.slice(0, 4);
  const dd = pts ? maxDrawdown(pts) : null;
  const risk = pts ? riskOf(pts) : null;
  const vs = world && world.length > 1 ? versusFund(orders.map((o) => ({ date: o.date, side: o.side, qty: o.qty, amount: o.qty * o.price + (o.side === 'buy' ? o.fees + o.ttf : 0) })), line.value, world) : null;
  // Big moves and the technical reading: always the last 6 months.
  const sixFrom = pts ? pts.length - 126 : 0;
  const allMoves = pts ? bigMoves(pts).filter((m) => m.index >= sixFrom) : [];
  const last = allMoves[allMoves.length - 1];
  const reading = pts && last ? readingAt(pts, last.index) : null;
  /* The chart is in the currency of the price: orders in euros are brought to it. */
  const mine = orders.map((o) => ({ date: o.date, n: o.side === 'buy' ? o.qty : -o.qty, px: line.toEur === 1 ? o.price : o.priceCcy ?? (o.fxRate ? o.price * o.fxRate : line.toEur ? o.price / line.toEur : 0) })).filter((o) => o.px > 0);
  /* The candles are in the currency of the listing, whatever the line says (a title that is not held has its price in euros). */
  const foreign = ccy ? ccy !== 'EUR' : line.toEur !== 1, ccyNote = foreign ? ' (devise de cotation)' : '', unit = !foreign ? '\u00a0€' : ccy === 'USD' ? '\u00a0$' : '';

  const year = (
            <div className="num border-t border-line pt-2.5">
              <div className="text-[12.5px] font-semibold text-ink">Sur 52 semaines{ccyNote}<Help text={HELP.range52} /></div>
              {r52 && <>
                <div className="mt-0.5 text-[15px] font-semibold text-ink">{r52.fromHigh > -0.05 ? 'Au plus haut' : pctS(r52.fromHigh)} {r52.fromHigh <= -0.05 && <span className="text-xs font-normal text-ink-muted">sous son plus haut</span>}</div>
                <div className="relative mt-2 h-2 rounded bg-gradient-to-r from-accent-red/20 via-bg-hover to-gain/20"><i className="absolute -top-1 h-4 w-1 rounded bg-ink" style={{ left: `calc(${r52.position * 100}% - 2px)` }} /></div>
                <div className="mt-1 flex justify-between text-xs text-ink-muted"><span>plus bas {fr(r52.low, 2)}</span><span>plus haut {fr(r52.high, 2)}</span></div>
                {rec && <div className="mt-1.5 text-xs text-ink-muted">Record{since ? ` depuis ${since}` : ''} : <b className="text-ink">{fr(rec.high, 2)}</b> le {dayLabel(rec.date, true)}{rec.pct <= -1 ? <> · {pctS(rec.pct)}, il faudrait {pctS((1 / (1 + rec.pct / 100) - 1) * 100)} pour y revenir</> : ' · au plus haut'}<Help text={HELP.record} /></div>}
              </>}
            </div>
  );
  return (
    <>
      {err && <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible).</p>}
      {!pts && !err && <Loading text="Lecture de l’historique des cours…" />}
      {pts && (
        <div className="flex flex-col gap-3">
          <PriceChart trendsBelow extra={year} verdict={verdict} valuation={valuation} pts={pts} symbol={symbol} ccyNote={ccyNote} unit={unit} orders={mine} avg={line.qty > 0 && line.toEur ? line.avgCost / line.toEur : null}>
            {reading && last && pts.length - 1 - last.index < 5 ? <TechReading r={reading} /> : <PriceNow pts={pts} move={last ?? null} />}
          </PriceChart>
          <div className="num grid gap-3 sm:grid-cols-2">
            <div className={tile}>
              <div className="text-xs text-ink-muted">Risque sur 1 an<Help text={HELP.risk} /></div>
              {risk ? <div className="mt-1"><span className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${RISK_CLS[risk.label]}`}>{risk.label}</span></div> : <div className="mt-1 text-ink-faint">—</div>}
              {dd && <div className="mt-2 text-xs text-ink-muted">Pire baisse sur 1 an : <b className="text-accent-red">{pctS(dd.pct)}</b> ({dayLabel(dd.from)} → {dayLabel(dd.to)})</div>}
              {risk && <div className="text-xs text-ink-muted">Bouge en moyenne de ±{fr(risk.avgMove, 1)}&nbsp;% par jour</div>}
            </div>
            {line.qty > 0 ? (
            <div className={tile} title="Chaque achat (et vente) de cette ligne rejoué sur un ETF MSCI World (Amundi, CW8) au cours de clôture du même jour. Pour une ligne entrée comme « déjà détenue », la date est celle de la saisie, pas celle de ton vrai achat.">
              <div className="text-xs text-ink-muted">Depuis ton achat{first ? ` (${dayLabel(first, true)})` : ''}<Help text={HELP.sinceBuy} /></div>
              {vs ? <>
                <div className="mt-0.5 flex gap-5"><div><div className="text-xs text-ink-muted">{line.name.length > 18 ? 'Ta ligne' : line.name}</div><div className={`text-[20px] font-semibold ${toneOf(vs.line)}`}>{pctS(vs.line)}</div></div>
                  <div><div className="text-xs text-ink-muted">ETF MSCI World</div><div className={`text-[20px] font-semibold ${toneOf(vs.fund)}`}>{pctS(vs.fund)}</div></div></div>
                <div className="mt-1 text-xs text-ink-muted">Même argent, mêmes dates : ≈ <b className="text-ink">{eur(Math.abs(vs.diff), 0)}</b> de {vs.diff >= 0 ? 'plus' : 'moins'} avec l’ETF</div>
              </> : <div className="mt-1 text-[13px] text-ink-faint">{world === null && first ? 'Lecture…' : 'Pas d’achat enregistré à comparer.'}</div>}
            </div>
            ) : (
              <div className={tile}>
                <div className="text-xs text-ink-muted">Le cours a fait<Help text={HELP.perf} /></div>
                <div className="mt-0.5 flex gap-6">
                  {([['sur 1 an', 252], ['sur 5 ans', 1260]] as const).map(([label, n]) => { const a = pts.length > n ? pts[pts.length - 1 - n].close : null; const v = a ? (pts[pts.length - 1].close / a - 1) * 100 : null;
                    return <div key={label}><div className="text-xs text-ink-muted">{label}</div><div className={`text-[20px] font-semibold ${v === null ? 'text-ink-faint' : toneOf(v)}`}>{v === null ? '—' : pctS(v)}</div></div>; })}
                </div>
              </div>
            )}
          </div>

          <RsiCard pts={pts} />
          <Peers line={line} own={pts} symbol={symbol} state={state} set={set} store={peerStore} />
        </div>
      )}
    </>
  );
}
