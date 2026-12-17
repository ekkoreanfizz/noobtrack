import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { breakdown } from '@/exposure';
import { exposurePositions } from '@/exposureLines';
import { fetchCandles, type Candle } from '@/priceStats';
import { PERIODS, rotation, rotationSentence, ZONES, type Zone } from '@/sectorRotation';
import { useLocalStorage } from '@/useLocalStorage';
import { fr } from '@/format';

const pts = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0pt${Math.abs(v) >= 2 ? 's' : ''}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const btn = (on: boolean) => `rounded-lg border px-2.5 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;

/** « Où va l'argent en ce moment »: sector funds against the market, and the user's share of each sector. */
export default function SectorRotation({ state }: { state: AppState }) {
  const [zone, setZone] = useLocalStorage<string>('noobtrack-rotation-zone', 'europe');
  const [days, setDays] = useLocalStorage<number>('noobtrack-rotation-periode', 30);
  const z: Zone = zone === 'us' ? 'us' : 'europe';
  const [candles, setCandles] = useState<Record<string, Candle[]> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setCandles(null); setFailed(false);
    const zz = ZONES[z];
    fetchCandles([zz.market, ...zz.funds.map((f) => f.ticker)]).then((res) => {
      if (!live) return;
      const out: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) out[t] = r.points;
      setCandles(out);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [z]);

  const shares = useMemo(() => {
    const expo = exposurePositions(computePositions(state).filter((p) => p.qty > 0 && p.value > 0), state.holdings);
    return new Map(breakdown(expo.kept, state.holdings, 'sectors').map((s) => [s.name, s.pct]));
  }, [state]);

  const period = PERIODS.find((p) => p.days === days) ?? PERIODS[1];
  const rot = candles ? rotation(z, period.days, candles) : null;
  const max = rot ? Math.max(1, ...rot.rows.map((r) => Math.abs(r.gap))) : 1;
  const behindMine = rot ? rot.rows.filter((r) => r.gap <= -1).slice(-2) : [];
  const mine = [...new Set(behindMine.map((r) => r.app))].reduce((s, a) => s + (shares.get(a) ?? 0), 0);

  return (
    <section aria-label="Où va l’argent en ce moment" className="rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Où va l’argent en ce moment</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Chaque secteur comparé à tout le marché ({ZONES[z].marketLabel}), d’après un fonds qui suit ce secteur</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex gap-1" role="group" aria-label="Zone">
            {(['europe', 'us'] as Zone[]).map((k) => <button key={k} type="button" aria-pressed={z === k} onClick={() => setZone(k)} className={btn(z === k)}>{ZONES[k].label}</button>)}
          </div>
          <div className="flex gap-1" role="group" aria-label="Période">
            {PERIODS.map((p) => <button key={p.days} type="button" aria-pressed={period.days === p.days} onClick={() => setDays(p.days)} className={btn(period.days === p.days)}>{p.label}</button>)}
          </div>
        </div>
      </div>

      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Les cours des fonds sectoriels n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>}
      {!failed && !candles && <p className="mt-3 text-[13px] text-ink-muted">Lecture des cours des secteurs…</p>}
      {candles && !rot && !failed && <p className="mt-3 text-[13px] text-ink-muted">Pas assez de cours pour cette période.</p>}

      {rot && (
        <>
          <div className="mt-3 rounded-lg bg-bg-hover/70 px-4 py-3">
            <p className="text-[14px] font-semibold text-ink">{rotationSentence(rot, period.long)}</p>
            {mine >= 5 && <p className="mt-0.5 text-[13px] text-ink-muted">Toi : {fr(mine, 0)}&nbsp;% de tes titres sont dans {behindMine.length > 1 ? 'les deux secteurs les plus en retard' : 'le secteur le plus en retard'}.</p>}
          </div>
          <table className="num mt-2 w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-muted">
              <th className="py-1.5 font-normal">Secteur</th><th className="py-1.5 font-normal"><span className="sr-only">Écart</span></th>
              <th className="py-1.5 text-right font-normal" title="Variation du fonds du secteur moins celle du marché, en points de %">Écart avec le marché</th>
              <th className="py-1.5 text-right font-normal" title="Part de tes titres dans ce secteur (fonds répartis selon leur indice)">Ta part</th>
            </tr></thead>
            <tbody>
              {rot.rows.map((r) => {
                const w = (Math.abs(r.gap) / max) * 50;
                const share = shares.get(r.app) ?? 0;
                return (
                  <tr key={r.ticker} className="border-t border-line" title={`${r.label} : ${r.pct >= 0 ? '+' : '−'}${fr(Math.abs(r.pct), 1)}\u00a0% (fonds ${r.ticker}) contre ${rot.market >= 0 ? '+' : '−'}${fr(Math.abs(rot.market), 1)}\u00a0% pour le marché`}>
                    <td className="py-2 pr-3 font-medium text-ink">{r.label}</td>
                    <td className="w-[38%] py-2"><div className="relative h-2.5" aria-hidden="true">
                      <span className="absolute left-1/2 top-[-3px] h-4 w-px bg-ink-faint" />
                      <i className={`absolute top-0 h-2.5 rounded-sm ${r.gap >= 0 ? 'bg-gain' : 'bg-accent-red'}`} style={{ left: `${r.gap >= 0 ? 50 : 50 - w}%`, width: `${w}%` }} />
                    </div></td>
                    <td className={`whitespace-nowrap py-2 pl-3 text-right ${r.gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pts(r.gap)}</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right text-ink-muted">{share >= 0.5 ? `${fr(share, 0)}\u00a0%` : '—'}{r.app !== r.label.replace(/ \(.*\)$/, '') && share >= 0.5 ? <span className="text-ink-faint"> ({r.app.toLowerCase()})</span> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[11.5px] text-ink-faint">
            Du {day(rot.from)} au {day(rot.to)} · cours Yahoo Finance des fonds {z === 'europe' ? 'iShares STOXX Europe 600 de chaque secteur' : 'SPDR de chaque secteur'}{rot.missing.length ? ` (${rot.missing.join(', ')} : cours indisponible)` : ''}. Une rotation se confirme sur plusieurs semaines : ni avis, ni conseil.
          </p>
        </>
      )}
    </section>
  );
}
