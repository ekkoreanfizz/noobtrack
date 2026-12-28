import Loading from '@/components/Loading';
import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { fr } from '@/format';
import OldCloses from '@/components/OldCloses';
import type { ClosesInfo } from '@/lineCloses';
import { bigMoves, datedOrders, range52, readingAt, versusFund, watchCandles, type Candle } from '@/priceStats';
import SheetFacts from '@/components/analysis/SheetFacts';
import TechReading from '@/components/analysis/TechReading';
import Peers, { type PeerStore } from '@/components/analysis/Peers';
import { useDaily } from '@/useDaily';
import PriceChart from '@/components/analysis/PriceChart';
import RsiCard from '@/components/analysis/RsiCard';
import { dayLabel, pctS } from '@/components/analysis/fmt';
import { recordGap } from '@/chartPatterns';
import type { Valuation } from '@/useValuation';
import type { Verdict } from '@/glance';
import { currentUiZoom } from '@/uiZoom';
import Help from '@/components/analysis/Help';
import { HELP } from '@/helpTexts';

/** High enough for the column beside the chart to hold everything without leaving a hole under the chart. */
const isTall = () => window.innerHeight / currentUiZoom() >= 1150;
function useTallWindow(): boolean {
  const [tall, setTall] = useState(isTall);
  useEffect(() => { const f = () => setTall(isTall()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return tall;
}

/** « Cours et risque » of a line: the chart with everything about the price beside it, the reading of a recent big move, then the RSI and the peers side by side. */
export default function RiskSheet({ line, state, set, peerStore, valuation, verdict }: { line: LineDividend; state: AppState; set: (fn: (p: AppState) => AppState) => void; peerStore?: PeerStore; valuation?: Valuation; verdict?: Verdict }) {
  const [pts, setPts] = useState<Candle[] | null>(null), [ccy, setCcy] = useState<string | null>(null);
  const [err, setErr] = useState(false), [info, setInfo] = useState<ClosesInfo | null>(null);
  const [world, setWorld] = useState<{ date: string; close: number }[] | null>(null);
  const orders = useMemo(() => state.brokerOrders.filter((o) => o.ticker === line.ticker && o.envelopeId === line.envelopeId && (o.side === 'buy' || o.side === 'sell')), [state.brokerOrders, line.ticker, line.envelopeId]);
  const tall = useTallWindow();
  // The symbol Yahoo answered for the day's quote (with its market suffix), else the line's ticker.
  const symbol = useDaily(state)?.get(line.key)?.symbol ?? line.ticker;
  const first = orders.map((o) => o.date).sort()[0] ?? null;

  useEffect(() => {
    let live = true;
    const stop = watchCandles(symbol, '10y', { got: (p, c, i) => { setPts(p); setCcy(c); setInfo(i); }, failed: () => setErr(true) });
    if (first) {
      const years = (Date.now() - new Date(`${first}T12:00:00`).getTime()) / (365.25 * 864e5);
      const range = years < 0.9 ? '1y' : years < 1.9 ? '2y' : years < 4.9 ? '5y' : 'max';
      fetch('/api/benchmark-history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ range, presets: ['WORLD'] }) })
        .then((r) => r.json()).then((j) => { if (live) setWorld((j.benchmarks ?? []).filter((b: { WORLD?: number | null }) => typeof b.WORLD === 'number').map((b: { date: string; WORLD: number }) => ({ date: String(b.date).slice(0, 10), close: b.WORLD }))); })
        .catch(() => live && setWorld([]));
    }
    return () => { live = false; stop(); };
  }, [symbol, first]);

  const r52 = pts ? range52(pts) : null;
  const rec = pts ? recordGap(pts) : null;
  const since = pts?.[0]?.date.slice(0, 4);
  const vs = world && world.length > 1 ? versusFund(orders.map((o) => ({ date: o.date, side: o.side, qty: o.qty, amount: o.qty * o.price + (o.side === 'buy' ? o.fees + o.ttf : 0) })), line.value, world) : null;
  // Big moves and the technical reading: always the last 6 months.
  const sixFrom = pts ? pts.length - 126 : 0;
  const allMoves = pts ? bigMoves(pts).filter((m) => m.index >= sixFrom) : [];
  const last = allMoves[allMoves.length - 1];
  const reading = pts && last && pts.length - 1 - last.index < 5 ? readingAt(pts, last.index) : null;
  /* The chart is in the currency of the price: orders in euros are brought to it. */
  const mine = orders.map((o) => ({ date: o.date, n: o.side === 'buy' ? o.qty : -o.qty, px: line.toEur === 1 ? o.price : o.priceCcy ?? (o.fxRate ? o.price * o.fxRate : line.toEur ? o.price / line.toEur : 0) })).filter((o) => o.px > 0);
  /* The candles are in the currency of the listing, whatever the line says (a title that is not held has its price in euros). */
  const foreign = ccy ? ccy !== 'EUR' : line.toEur !== 1, ccyNote = foreign ? ' (devise de cotation)' : '', unit = !foreign ? '\u00a0€' : ccy === 'USD' ? '\u00a0$' : '';

  /* A line entered as « déjà détenue », or at a price the title did not have that day: the date is the one of the entry, not of the purchase. */
  const undated = pts && line.avgCost > 0 && orders.length && (orders.some((o) => o.initial) || !datedOrders(mine, pts)) ? (line.price / line.avgCost - 1) * 100 : null;
  const facts = (card: boolean) => pts && <SheetFacts card={card} pts={pts} move={reading ? null : last ?? null} held={line.qty > 0} name={line.name} first={first} vs={vs} undated={undated} reading={world === null && !!first} />;
  const year = (
            <div className="num border-t border-line pt-2.5">
              <div className="text-[12.5px] font-semibold text-ink">Sur 52 semaines, en clôture{ccyNote}<Help text={HELP.range52} /></div>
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
          {info?.old && <OldCloses info={info} className="text-[12.5px] text-ink-muted" />}
          <PriceChart trendsBelow extra={<>{year}{tall && facts(false)}</>} verdict={verdict} valuation={valuation} pts={pts} symbol={symbol} ccyNote={ccyNote} unit={unit} orders={mine} avg={line.qty > 0 && line.toEur ? line.avgCost / line.toEur : null}>
            {reading && <TechReading r={reading} />}
          </PriceChart>
          <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <RsiCard pts={pts} />
            <div className="flex min-w-0 flex-col gap-3">
              {!tall && facts(true)}
              <Peers line={line} own={pts} symbol={symbol} state={state} set={set} store={peerStore} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
