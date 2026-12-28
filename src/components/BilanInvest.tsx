import Loading from '@/components/Loading';
import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { useYearLines } from '@/useYearLines';
import { dayFr } from '@/chartDates';
import { realizedGains } from '@/realized';
import { eur0, fr, isoLocal } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const pctS = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`;
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');

/** Bilan: how the investments did over the period, and the lines that moved most (purchases and sales included). */
export default function BilanInvest({ state, from, to, gain, startValue, dividends, fees }: {
  state: AppState; from: string; to: string; gain: number | null; startValue: number | null; dividends: number; fees: number;
}) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0 && p.value > 0), [state]);
  const moves = useYearLines(state, from, to);
  const realized = realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date <= to) }).total - realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date < from) }).total;
  if (!positions.length) return null;
  const over = to < isoLocal();
  const pct = gain !== null && startValue ? (gain / startValue) * 100 : null;
  // A line that lost is never among the best, nor one that gained among the worst.
  const best = moves?.filter((m) => m.pct > 0).slice(0, 3) ?? [], worst = moves?.filter((m) => m.pct < 0).slice(-3).reverse() ?? [];
  const tile = 'rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2.5';
  return (
    <section className={`${DASH_FRAME} px-5 py-4`} aria-label="Performance des investissements">
      <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Performance des investissements {over ? `du ${dayFr(from)} au ${dayFr(to)}` : `depuis le ${dayFr(from)}`}</h2>
      <div className="num mt-3 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(125px,1fr))]">
        <div className={tile} title="Hausse ou baisse des cours, ventes et dividendes : sans les versements ni les lignes entrées dans l’appli"><div className="text-xs text-ink-muted">Gagné</div><div className={`text-[18px] font-semibold ${gain === null ? 'text-ink' : tone(gain)}`}>{gain === null ? '—' : signed(gain)}</div></div>
        <div className={tile} title="Gagné ÷ valeur des comptes au début de la période"><div className="text-xs text-ink-muted">Performance</div><div className={`text-[18px] font-semibold ${pct === null ? 'text-ink' : tone(pct)}`}>{pct === null ? '—' : pctS(pct)}</div></div>
        <div className={tile} title="Gains des ventes faites sur la période"><div className="text-xs text-ink-muted">Plus-values réalisées</div><div className={`text-[18px] font-semibold ${tone(realized)}`}>{signed(realized)}</div></div>
        <div className={tile}><div className="text-xs text-ink-muted">Dividendes</div><div className="text-[18px] font-semibold text-ink">{eur0(dividends)}</div>{fees > 0.5 && <div className="text-xs text-ink-muted">frais d’ordres : {eur0(fees)}</div>}</div>
      </div>
      {moves === null ? <Loading text="Lecture des cours de la période…" className="mt-3" /> : moves.length > 0 && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {[{ t: 'En hausse', l: best }, { t: 'En baisse', l: worst }].filter((g) => g.l.length).map((g) => (
            <div key={g.t}><div className="text-xs text-ink-muted">{g.t}</div>
              {g.l.map((m) => <div key={m.ticker} className="num flex justify-between border-b border-line py-1.5 text-[13px] last:border-0"><span className="truncate pr-2 text-ink">{m.name}</span><span className={`font-semibold ${tone(m.pct)}`}>{pctS(m.pct)}</span></div>)}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-ink-faint">Chaque ligne part du {dayFr(from)}, ou de ton achat s’il est plus récent : tes achats et ventes comptent, pas les dividendes. Même calcul que dans « Mon année ».</p>
    </section>
  );
}
