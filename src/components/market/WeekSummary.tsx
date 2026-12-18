import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { usePortfolioSnapshots } from '@/localSnapshots';
import { buildWeek, WEEK_INDICES } from '@/weekSummary';
import { eur, fr } from '@/format';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), 0)}`;
const tone = (v: number) => (v >= 0.05 ? 'text-gain' : v <= -0.05 ? 'text-accent-red' : 'text-ink-muted');
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/** « La semaine »: the markets and the user's investments over the last 7 days, best and worst lines. */
export default function WeekSummary({ state }: { state: AppState }) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const daily = useDaily(state, positions.length > 0);
  const pf = usePortfolioSnapshots();
  const [candles, setCandles] = useState<Record<string, Candle[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const symbols = useMemo(() => [...new Set([...(daily?.values() ?? [])].map((q) => q.symbol).filter((s): s is string => !!s))].sort(), [daily]);
  const sig = symbols.join(',');

  useEffect(() => {
    let live = true;
    fetchCandles([...WEEK_INDICES.map((i) => i.ticker), ...symbols]).then((res) => {
      if (!live) return;
      const out: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) out[t] = r.points;
      if (!Object.keys(out).length) { setFailed(true); return; }
      setFailed(false); setCandles(out);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const w = useMemo(() => (candles ? buildWeek(state, positions, daily, candles, pf) : null), [candles, state, positions, daily, pf]);
  const mine = w?.gain ?? w?.estimate ?? null;
  const best = w ? w.lines.slice(0, 3).filter((l) => l.pct > 0) : [];
  const worst = w ? w.lines.slice(-3).reverse().filter((l) => l.pct < 0 && !best.includes(l)) : [];
  const cac = w?.indices.find((i) => i.id === 'cac');

  return (
    <section aria-label="La semaine" className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6">
      <h2 className="text-[15px] font-semibold text-ink">La semaine</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Les marchés et tes placements sur les 7 derniers jours{w?.from && w.to ? `, du ${day(w.from)} au ${day(w.to)} (clôtures)` : ''}</p>
      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Les cours de la semaine n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>}
      {!failed && !w && <p className="mt-3 text-[13px] text-ink-muted">Lecture des cours de la semaine…</p>}
      {w && (
        <>
          {mine && (
            <div className="mt-3 rounded-lg bg-bg-hover/70 px-4 py-3">
              <p className="text-[14px] font-semibold text-ink">
                Tes placements : <span className={tone(mine.eur)}>{signed(mine.eur)}</span>{mine.pct !== null && <> (<span className={tone(mine.pct)}>{pct(mine.pct)}</span>)</>} sur la semaine{cac ? <>, le CAC 40 {pct(cac.pct)}</> : null}.
              </p>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">
                {w.gain ? 'D’après les jours notés par l’appli, sans compter l’argent que tu as ajouté (ventes et dividendes compris).'
                  : 'Estimation sur tes lignes d’aujourd’hui : l’appli n’a pas de jour noté il y a une semaine, les achats et ventes de la semaine ne sont pas pris en compte.'}
              </p>
            </div>
          )}
          <div className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2">
            <div>
              <h3 className="text-[12.5px] font-medium text-ink-muted">Les marchés</h3>
              <ul className="mt-1 divide-y divide-line">
                {w.indices.map((i) => <li key={i.id} className="flex justify-between py-1.5 text-[13.5px]"><span className="text-ink">{i.label}</span><span className={`num font-medium ${tone(i.pct)}`}>{pct(i.pct)}</span></li>)}
                {!w.indices.length && <li className="py-1.5 text-[13px] text-ink-muted">Cours des indices indisponibles.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-[12.5px] font-medium text-ink-muted">Tes lignes</h3>
              {!positions.length ? <p className="mt-1 text-[13px] text-ink-muted">Ajoute tes actions et tes ETF dans Investissements pour voir ici celles qui ont le plus bougé.</p>
                : !w.lines.length ? <p className="mt-1 text-[13px] text-ink-muted">{daily ? 'Pas assez de cours pour tes lignes cette semaine.' : 'Lecture des cours de tes lignes…'}</p> : (
                  <ul className="mt-1 divide-y divide-line">
                    {[...best.map((l) => ({ l, up: true })), ...worst.map((l) => ({ l, up: false }))].map(({ l, up }) => (
                      <li key={l.key} className="flex items-center justify-between gap-3 py-1.5 text-[13.5px]" title={`${l.name} : ${pct(l.pct)} sur la semaine, soit environ ${signed(l.eur)} sur ta ligne`}>
                        <span className="min-w-0 truncate text-ink"><span className="text-ink-faint">{up ? '▲' : '▼'}</span> {l.name}</span>
                        <span className={`num shrink-0 font-medium ${tone(l.pct)}`}>{pct(l.pct)} <span className="font-normal text-ink-muted">· {signed(l.eur)}</span></span>
                      </li>
                    ))}
                    {!best.length && !worst.length && <li className="py-1.5 text-[13px] text-ink-muted">Tes lignes n’ont presque pas bougé.</li>}
                  </ul>
                )}
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-ink-faint">Dernière clôture contre la clôture d’il y a 7 jours · cours Yahoo Finance · les secteurs de la semaine sont juste en dessous.</p>
        </>
      )}
    </section>
  );
}
