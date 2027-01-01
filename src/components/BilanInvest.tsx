import Loading from '@/components/Loading';
import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { useYearLines } from '@/useYearLines';
import { dayFr, dayMonth } from '@/chartDates';
import { realizedGains } from '@/realized';
import { eur0, fr, isoLocal } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const pctS = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`;
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');

/** Bilan: how the investments did over the period, and the lines that moved most (purchases and sales included). */
export default function BilanInvest({ state, from, to, result, dividends, fees, since }: {
  state: AppState; from: string; to: string; result: { gain: number; pct: number | null } | null; dividends: number; fees: number;
  /** First day of the month or year: a sale is dated, it counts even before the day the record starts (`from`). */ since: string;
}) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0 && p.value > 0), [state]);
  const moves = useYearLines(state, from, to);
  // Gain of the sales of the period, line by line, against what was paid.
  const sales = useMemo(() => {
    const m = new Map<string, number>(), upTo = (keep: (d: string) => boolean) => realizedGains({ brokerOrders: state.brokerOrders.filter((o) => keep(o.date.slice(0, 10))) }).lines;
    for (const l of upTo((d) => d <= to)) m.set(l.ticker, (m.get(l.ticker) ?? 0) + l.gain);
    for (const l of upTo((d) => d < since)) m.set(l.ticker, (m.get(l.ticker) ?? 0) - l.gain);
    return m;
  }, [state.brokerOrders, since, to]);
  const realized = [...sales.values()].reduce((s, v) => s + v, 0);
  if (!positions.length) return null;
  const over = to < isoLocal();
  const gain = result?.gain ?? null, pct = result?.pct ?? null;
  // A line that lost is never among the best, nor one that gained among the worst.
  const best = moves?.filter((m) => m.pct > 0).slice(0, 3) ?? [], worst = moves?.filter((m) => m.pct < 0).slice(-3).reverse() ?? [];
  const tile = 'rounded-xl border-[1.5px] border-line bg-bg-hover/60 px-3 py-2';
  return (
    <section className={`${DASH_FRAME} px-6 py-4`} aria-label="Performance des investissements">
      <h2 className="pb-1 text-[15px] font-semibold text-ink">Performance des investissements {over ? `du ${dayFr(from)} au ${dayFr(to)}` : `depuis le ${dayFr(from)}`}</h2>
      <div className="num mt-3 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(125px,1fr))]">
        <div className={tile} title="Hausse ou baisse des cours, ventes et dividendes : sans les versements ni les lignes entrées dans l’appli"><div className="text-xs text-ink-muted">Gagné</div><div className={`text-[18px] font-medium ${gain === null ? 'text-ink' : tone(gain)}`}>{gain === null ? '—' : signed(gain)}</div></div>
        <div className={tile} title="Hausse ou baisse de chaque jour, rapportée à l’argent placé ce jour-là : un versement en cours de route ne la change pas. Elle peut donc avoir un autre signe que le montant gagné"><div className="text-xs text-ink-muted">Performance</div><div className={`text-[18px] font-medium ${pct === null ? 'text-ink' : tone(pct)}`}>{pct === null ? '—' : pctS(pct)}</div></div>
        <div className={tile} title={`Ce que tes ventes ont rapporté par rapport à ton prix d’achat, depuis le ${dayFr(since)}`}><div className="text-xs text-ink-muted">Plus-values réalisées</div><div className={`text-[18px] font-medium ${tone(realized)}`}>{signed(realized)}</div></div>
        <div className={tile}><div className="text-xs text-ink-muted">Dividendes</div><div className="text-[18px] font-medium text-ink">{eur0(dividends)}</div>{fees > 0.5 && <div className="text-xs text-ink-muted">frais d’ordres : {eur0(fees)}</div>}</div>
      </div>
      {moves === null ? <Loading text="Lecture des cours de la période…" className="mt-3" /> : moves.length > 0 && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {[{ t: 'En hausse', l: best }, { t: 'En baisse', l: worst }].filter((g) => g.l.length).map((g) => (
            <div key={g.t}><div className="text-xs text-ink-muted">{g.t}</div>
              {g.l.map((m) => <div key={m.ticker} className="num flex justify-between border-b border-line py-1.5 text-[13px] last:border-0"><span className="min-w-0 pr-2 text-ink"><span className="block truncate">{m.name}</span>{m.sold && <span className="block text-[11.5px] text-ink-muted">{m.held ? 'En partie vendue' : 'Vendue'} le {dayMonth(m.sold)} : {signed(sales.get(m.ticker) ?? 0)} depuis l’achat</span>}</span><span className={`font-medium ${tone(m.pct)}`}>{pctS(m.pct)}</span></div>)}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-ink-faint">Chaque ligne part du {dayFr(from)}, ou de ton achat s’il est plus récent : tes achats comptent, pas les dividendes. Une ligne vendue s’arrête à ton prix de vente.</p>
    </section>
  );
}
