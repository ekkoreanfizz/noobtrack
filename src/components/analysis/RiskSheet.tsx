import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import type { LineDividend } from '@/dividendStats';
import { Modal } from '@/components/ui';
import { chartTip } from '@/components/ChartTip';
import { useChartColors } from '@/theme';
import { eur, fr } from '@/format';
import { bigMoves, fetchCandles, maxDrawdown, range52, readingAt, riskOf, RISK_HINT, sma, versusFund, type Candle } from '@/priceStats';
import SheetTabs, { type SheetTab } from '@/components/analysis/SheetTabs';
import TechReading from '@/components/analysis/TechReading';
import Peers from '@/components/analysis/Peers';
import { useDaily } from '@/useDaily';
import { dayLabel, pctS, RISK_CLS, toneOf } from '@/components/analysis/fmt';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';

/** « Cours et risque » of a line: 52 weeks, risk, the same money in an ETF World, 6-month chart, technical reading, peers. */
export default function RiskSheet({ line, state, set, accountName, onTab, onClose, actions, noDividend }: {
  line: LineDividend; state: AppState; set: (fn: (p: AppState) => AppState) => void; accountName: string; onTab: (t: SheetTab) => void; onClose: () => void;
  /** Buttons shown beside the tabs (Acheter, Vendre from Investissements). */
  actions?: ReactNode; noDividend?: boolean;
}) {
  const cc = useChartColors();
  const [pts, setPts] = useState<Candle[] | null>(null);
  const [err, setErr] = useState(false);
  const [world, setWorld] = useState<{ date: string; close: number }[] | null>(null);
  const orders = useMemo(() => state.brokerOrders.filter((o) => o.ticker === line.ticker && o.envelopeId === line.envelopeId && (o.side === 'buy' || o.side === 'sell')), [state.brokerOrders, line.ticker, line.envelopeId]);
  // The symbol Yahoo answered for the day's quote (with its market suffix), else the line's ticker.
  const symbol = useDaily(state)?.get(line.key)?.symbol ?? line.ticker;
  const first = orders.map((o) => o.date).sort()[0] ?? null;

  useEffect(() => {
    let live = true;
    fetchCandles([symbol]).then((r) => { const x = r[symbol]; if (!live) return; if (x && 'points' in x && x.points.length) setPts(x.points); else setErr(true); }).catch(() => live && setErr(true));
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
  const six = pts ? pts.slice(-126) : [];
  const offset = pts ? pts.length - six.length : 0;
  const m20 = pts ? sma(pts, 20) : [], m50 = pts ? sma(pts, 50) : [];
  const data = six.map((p, i) => ({ date: p.date, close: p.close, m20: m20[offset + i], m50: m50[offset + i] }));
  const moves = pts ? bigMoves(pts).filter((m) => m.index >= offset) : [];
  const last = moves[moves.length - 1];
  const reading = pts && last ? readingAt(pts, last.index) : null;
  const ccyNote = line.toEur === 1 ? '' : ' (devise de cotation)';

  return (
    <Modal open onClose={onClose} title={line.name} maxWidth="max-w-4xl">
      <p className="-mt-2 mb-2 text-[13px] text-ink-muted">{accountName} · {line.qty.toLocaleString('fr-FR')} part{line.qty > 1 ? 's' : ''} · PRU {eur(line.avgCost)} · cours {eur(line.price)}</p>
      <div className="flex flex-wrap items-start justify-between gap-2"><SheetTabs tab="risque" onTab={onTab} noDividend={noDividend} />{actions}</div>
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
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[15px] font-semibold text-ink">Cours sur 6 mois{ccyNote}</h3>
              <span className="text-xs text-ink-muted"><span style={{ color: cc.text }}>━</span> cours · <span className="text-accent-blue">━</span> moyenne 20 jours · <span className="text-accent-amber">━</span> moyenne 50 jours · ● gros mouvement</span></div>
            <div className="mt-2 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={cc.grid} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={(d: string) => dayLabel(d)} minTickGap={50} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: cc.muted, fontSize: 11 }} domain={['auto', 'auto']} width={48} axisLine={false} tickLine={false} tickFormatter={(v: number) => fr(v, 0)} />
                  <Tooltip content={chartTip({ title: (d) => dayLabel(String(d), true), value: (v) => fr(v, 2), name: (k) => (k === 'close' ? 'Cours' : k === 'm20' ? 'Moyenne 20 jours' : 'Moyenne 50 jours') })} />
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
      <div className="mt-3 flex justify-end"><button onClick={onClose} className="btn-primary">Terminé</button></div>
    </Modal>
  );
}
