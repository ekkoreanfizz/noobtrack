import { F } from '@/forme';
import { trends } from '@/chartTrends';
import { maxDrawdown, riskOf } from '@/priceStats';
import { RISK_CLS, toneOf } from '@/components/analysis/fmt';
import Loading from '@/components/Loading';
import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { fr } from '@/format';
import { bigMoves, datedOrders, fetchCandles, range52, readingAt, versusFund, type Candle } from '@/priceStats';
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
  const [err, setErr] = useState(false);
  const [world, setWorld] = useState<{ date: string; close: number }[] | null>(null);
  const orders = useMemo(() => state.brokerOrders.filter((o) => o.ticker === line.ticker && o.envelopeId === line.envelopeId && (o.side === 'buy' || o.side === 'sell')), [state.brokerOrders, line.ticker, line.envelopeId]);
  const tall = useTallWindow();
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
  const f = F();
  const peersOf = <Peers line={line} own={pts ?? []} symbol={symbol} state={state} set={set} store={peerStore} />;
  const gain = (line.price / line.avgCost - 1) * 100, risk = pts ? riskOf(pts) : null, dd = pts ? maxDrawdown(pts) : null, tr = pts ? trends(pts) : [];
  const T = { haussière: ['↗', 'bg-gain/15 text-gain'], baissière: ['↘', 'bg-accent-red/10 text-accent-red'], neutre: ['→', 'bg-bg-hover text-ink-muted'] } as const;
  const tile = 'num flex min-w-0 flex-col justify-center rounded-xl border border-line bg-bg-card px-4 py-2.5', small = 'truncate text-[12px] text-ink-muted', large = 'text-[21px] font-semibold leading-tight';
  const bar = r52 && <div className="relative my-1.5 h-2 rounded bg-gradient-to-r from-accent-red/20 via-bg-hover to-gain/20"><i className="absolute -top-1 h-4 w-1 rounded bg-ink" style={{ left: `calc(${r52.position * 100}% - 2px)` }} /></div>;
  const money = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 0)}\u00a0€`;
  const mineTile = <div className={tile}><div className={small}>Ton gain</div><div className={`${large} ${toneOf(gain)}`}>{pctS(gain)}</div><div className={small}>{money((line.price - line.avgCost) * line.qty)} sur ton PRU de {fr(line.avgCost, 2)}{'\u00a0'}€</div></div>;
  const riskTile = <div className={tile}><div className={small}>Risque sur 1 an</div><div className="py-0.5">{risk && <span className={`rounded-full px-3 py-0.5 text-[15px] font-semibold ${RISK_CLS[risk.label]}`}>{risk.label}</span>}</div><div className={small}>pire baisse {pctS(dd?.pct ?? null)}</div></div>;
  const yearTile = r52 && <div className={tile}><div className="flex items-baseline justify-between"><span className={small}>Sur 52 semaines</span><b className="text-[14px] text-ink">{pctS(r52.fromHigh)}{f === 'B' && ' sous le plus haut'}</b></div>{bar}<div className="flex justify-between text-[12px] text-ink-muted"><span>{fr(r52.low, 2)}</span><span>{fr(r52.high, 2)}</span></div></div>;
  const trendTile = <div className={tile}><div className={small}>Tendances</div><div className="mt-1 grid grid-cols-3 gap-1.5">{tr.map((t) => <div key={t.days} className={`rounded-lg py-1 text-center ${T[t.state][1]}`}><b className="text-[15px]">{T[t.state][0]}</b><div className="text-[11.5px]">{t.label}</div></div>)}</div></div>;
  if (f && pts) {
    const chart = <PriceChart trendsBelow extra={f === 'C' ? [<div key="a" className="flex flex-col gap-3">{year}{facts(false)}</div>, <div key="b" className="h-[430px]"><RsiCard pts={pts} /></div>, <div key="c">{peersOf}</div>] : f === 'A' ? year : null} verdict={verdict} valuation={valuation} pts={pts} symbol={symbol} ccyNote={ccyNote} unit={unit} orders={mine} avg={line.qty > 0 && line.toEur ? line.avgCost / line.toEur : null} />;
    if (f === 'C') return chart;
    if (f === 'A') return <div className="flex flex-col gap-3">{chart}<div className="grid items-stretch gap-3" style={{ gridTemplateColumns: 'minmax(0,1.15fr) 250px minmax(0,1.3fr)' }}><RsiCard pts={pts} /><div className="grid gap-3">{mineTile}{riskTile}</div>{peersOf}</div></div>;
    const priceTile = <div className={tile}><div className={small}>Cours</div><div className={`${large} text-ink`}>{fr(line.price, 2)}{unit}</div><div className={small}>{pctS(r52 ? (pts[pts.length - 1].close / pts[Math.max(0, pts.length - 253)].close - 1) * 100 : null)} sur 1 an</div></div>;
    const zones = <div className="flex min-w-0 flex-col rounded-xl border border-line bg-bg-card px-4 py-3"><h3 className="mb-1 text-[15px] font-semibold text-ink">Soutiens et plafonds</h3><div id="zones-ici" /></div>;
    const li = 'flex items-baseline justify-between gap-2 text-[13px] text-ink-muted';
    if (f === 'F' || f === 'G') return <div className="flex flex-col gap-3"><div className="grid items-stretch gap-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 280px' }}><div className="flex min-w-0 flex-col gap-3">{chart}{f === 'F' && <RsiCard pts={pts} />}</div>
      <aside className="num flex min-w-0 flex-col gap-6 rounded-xl border border-line bg-bg-card px-5 py-5">
        <div><div className="text-[30px] font-semibold leading-tight text-ink">{fr(line.price, 2)}{unit}</div><div className={`mt-1 text-[16px] font-semibold ${toneOf(gain)}`}>{pctS(gain)} <span className="text-[13px] font-normal text-ink-muted">sur ton PRU, {money((line.price - line.avgCost) * line.qty)}</span></div></div>
        <div className="border-t border-line pt-5"><h3 className="mb-2.5 text-[14px] font-semibold text-ink">Sur 52 semaines</h3>{bar}<div className="mt-1.5 flex justify-between text-[12.5px] text-ink-muted"><span>{r52 && fr(r52.low, 2)}</span><span>{r52 && fr(r52.high, 2)}</span></div></div>
        <div className="border-t border-line pt-5"><h3 className="mb-2.5 text-[14px] font-semibold text-ink">Tendances</h3><div className="flex flex-col gap-2">{tr.map((t) => <div key={t.days} className={li}><span>{t.label}</span><b className={`font-semibold ${T[t.state][1].split(' ')[1]}`}>{T[t.state][0]} {t.state}</b></div>)}</div></div>
        <div className="border-t border-line pt-5"><h3 className="mb-1.5 text-[14px] font-semibold text-ink">Soutiens et plafonds</h3><div id="zones-ici" /></div>
      </aside></div>{peersOf}<p id="notes-ici" className="px-1 text-[11.5px] leading-snug text-ink-faint" /></div>;
    if (f === 'E') return <div className="grid items-stretch gap-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 440px' }}><div className="flex min-w-0 flex-col gap-3">{chart}<div className="min-h-[372px] flex-1"><RsiCard pts={pts} /></div></div><div className="flex min-w-0 flex-col gap-3"><div className="grid grid-cols-2 gap-3">{priceTile}{mineTile}{yearTile}{riskTile}<div className="col-span-2 grid">{trendTile}</div></div>{zones}<div>{peersOf}</div><p id="notes-ici" className="mt-auto px-1 text-[11.5px] leading-snug text-ink-faint" /></div></div>;
    if (f === 'B') return <div className="flex flex-col gap-3"><div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1.15fr 1.5fr 1.4fr 1fr' }}>{priceTile}{mineTile}{yearTile}{trendTile}{riskTile}</div>{chart}<div className="grid items-stretch gap-3" style={{ gridTemplateColumns: '290px minmax(0,1fr) minmax(0,1.1fr)' }}>{zones}<RsiCard pts={pts} />{peersOf}</div></div>;
    return <div className="grid items-stretch gap-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 500px' }}>{chart}<div className="flex min-w-0 flex-col gap-3"><div className="grid grid-cols-2 gap-3">{priceTile}{mineTile}{yearTile}{riskTile}<div className="col-span-2 grid">{trendTile}</div></div>{zones}<div className="min-h-0 flex-1"><RsiCard pts={pts} /></div><div>{peersOf}</div></div></div>;
  }
  return (
    <>
      {err && <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible).</p>}
      {!pts && !err && <Loading text="Lecture de l’historique des cours…" />}
      {pts && (
        <div className="flex flex-col gap-3">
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
