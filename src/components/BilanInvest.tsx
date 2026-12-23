import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { cleanName, keyOf } from '@/recap';
import { useDaily } from '@/useDaily';
import { fetchCandles, type Candle } from '@/priceStats';
import { realizedGains } from '@/realized';
import { eur0, fr } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const pctS = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`;
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');
const closeAt = (pts: Candle[], d: string) => { let c: number | null = null; for (const p of pts) { if (p.date > d) break; c = p.close; } return c; };

/** Bilan: how the investments did over the period, and the lines that moved most (price change of each line held). */
export default function BilanInvest({ state, from, to, gain, startValue, dividends, fees }: {
  state: AppState; from: string; to: string; gain: number | null; startValue: number | null; dividends: number; fees: number;
}) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0 && p.value > 0), [state]);
  const daily = useDaily(state);
  const [moves, setMoves] = useState<{ key: string; name: string; pct: number }[] | null>(null);
  const symbols = positions.map((p) => ({ p, s: daily?.get(keyOf(p))?.symbol ?? p.ticker }));
  const sig = symbols.map((x) => x.s).sort().join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    fetchCandles(symbols.map((x) => x.s)).then((r) => {
      const out: { key: string; name: string; pct: number }[] = [];
      for (const { p, s } of symbols) {
        const x = r[s];
        if (!x || !('points' in x)) continue;
        const a = closeAt(x.points, from < to ? new Date(new Date(`${from}T12:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10) : from), b = closeAt(x.points, to);
        if (a && b) out.push({ key: keyOf(p), name: cleanName(p.name), pct: (b / a - 1) * 100 });
      }
      if (live) setMoves(out.sort((m, n) => n.pct - m.pct));
    }).catch(() => live && setMoves([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, from, to]);
  const realized = realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date <= to) }).total - realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date < from) }).total;
  if (!positions.length) return null;
  const pct = gain !== null && startValue ? (gain / startValue) * 100 : null;
  const best = moves?.slice(0, 3) ?? [], worst = moves && moves.length > 3 ? moves.slice(-Math.min(3, moves.length - 3)).reverse() : [];
  const tile = 'rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5';
  return (
    <section className={`${DASH_FRAME} px-5 py-4`} aria-label="Performance des investissements">
      <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Performance des investissements</h2>
      <div className="num mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className={tile} title="Hausse ou baisse des cours, ventes et dividendes : sans les versements ni les lignes entrées dans l’appli"><div className="text-xs text-ink-muted">Gagné</div><div className={`text-[18px] font-semibold ${gain === null ? 'text-ink' : tone(gain)}`}>{gain === null ? '—' : signed(gain)}</div></div>
        <div className={tile} title="Gagné ÷ valeur des comptes au début de la période"><div className="text-xs text-ink-muted">Performance</div><div className={`text-[18px] font-semibold ${pct === null ? 'text-ink' : tone(pct)}`}>{pct === null ? '—' : pctS(pct)}</div></div>
        <div className={tile} title="Gains des ventes faites sur la période"><div className="text-xs text-ink-muted">Plus-values réalisées</div><div className={`text-[18px] font-semibold ${tone(realized)}`}>{signed(realized)}</div></div>
        <div className={tile}><div className="text-xs text-ink-muted">Dividendes</div><div className="text-[18px] font-semibold text-ink">{eur0(dividends)}</div>{fees > 0.5 && <div className="text-xs text-ink-muted">frais d’ordres : {eur0(fees)}</div>}</div>
      </div>
      {moves === null ? <p className="mt-3 text-[13px] text-ink-muted">Lecture des cours de la période…</p> : moves.length > 0 && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {[{ t: 'Meilleures lignes', l: best }, { t: 'Moins bonnes lignes', l: worst }].filter((g) => g.l.length).map((g) => (
            <div key={g.t}><div className="text-xs text-ink-muted">{g.t}</div>
              {g.l.map((m) => <div key={m.key} className="num flex justify-between border-b border-line py-1.5 text-[13px] last:border-0"><span className="truncate pr-2 text-ink">{m.name}</span><span className={`font-semibold ${tone(m.pct)}`}>{pctS(m.pct)}</span></div>)}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-ink-faint">Évolution du cours de chaque ligne détenue sur la période (Yahoo Finance), sans tenir compte de tes achats et ventes.</p>
    </section>
  );
}
