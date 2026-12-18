import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { breakdown } from '@/exposure';
import { exposurePositions } from '@/exposureLines';
import { fetchCandles, type Candle } from '@/priceStats';
import { groupRotation, PERIODS, periodWords, rotation, rotationSentence, ZONES, type Rotation, type Zone } from '@/sectorRotation';
import { useLocalStorage } from '@/useLocalStorage';
import { fr } from '@/format';
import RotationZone from '@/components/market/RotationZone';

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const btn = (on: boolean) => `rounded-lg border px-2.5 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line text-ink-muted hover:bg-bg-hover hover:text-ink'}`;
const QUARTER = 15 * 60 * 1000;
const grouped = (r: Rotation | null) => (r ? groupRotation(r) : null);
const IN_ZONE: Record<Zone, string> = { europe: 'en Europe', us: 'aux États-Unis' };

/**
 * « Où va l'argent »: sector funds against the market, and the user's share of each sector.
 * `both`: Europe and United States side by side (Actualité du marché); otherwise one zone at a time.
 * « Aujourd’hui » is read again every 15 minutes while the page is open.
 */
export default function SectorRotation({ state, both = false, days: forced, onDays, locked = false, noToday = false }: {
  state: AppState; both?: boolean; days?: number; onDays?: (d: number) => void;
  /** The period is the page's (« Marché du jour »: today only): no buttons to change it. */
  locked?: boolean;
  /** « Marché de la semaine »: no « Aujourd’hui » (that is « Marché du jour »). */
  noToday?: boolean;
}) {
  const [zone, setZone] = useLocalStorage<string>('noobtrack-rotation-zone', 'europe');
  const [saved, setSaved] = useLocalStorage<number>('noobtrack-rotation-periode', 30);
  // On « Actualité du marché » the period follows the Jour / Semaine tab (`days`); elsewhere it is kept.
  const days = forced ?? saved, setDays = onDays ?? setSaved;
  const z: Zone = zone === 'us' ? 'us' : 'europe';
  const zones: Zone[] = both ? ['europe', 'us'] : [z];
  const [candles, setCandles] = useState<Partial<Record<Zone, Record<string, Candle[]>>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const period = PERIODS.find((p) => p.days === days) ?? PERIODS[2];

  useEffect(() => {
    if (period.days !== 1) return;
    const t = window.setInterval(() => setTick((n) => n + 1), QUARTER);
    return () => window.clearInterval(t);
  }, [period.days]);

  useEffect(() => {
    let live = true;
    if (!tick) { setCandles(null); setFailed(false); }
    Promise.all(zones.map(async (k) => {
      const zz = ZONES[k];
      const res = await fetchCandles([zz.market, ...zz.funds.map((f) => f.ticker)], period.days === 1 ? QUARTER - 30000 : undefined);
      const out: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) out[t] = r.points;
      return [k, out] as const;
    })).then((list) => {
      if (!live) return;
      // Nothing read for any market: the connection failed, not « not enough prices ».
      if (!list.some(([k, out]) => out[ZONES[k].market]?.length)) { setFailed(true); return; }
      setFailed(false);
      setCandles(Object.fromEntries(list));
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [z, both, tick, period.days === 1]);

  const shares = useMemo(() => {
    const expo = exposurePositions(computePositions(state).filter((p) => p.qty > 0 && p.value > 0), state.holdings);
    return new Map(breakdown(expo.kept, state.holdings, 'sectors').map((s) => [s.name, s.pct]));
  }, [state]);

  const rots = zones.map((k) => ({ k, rot: candles?.[k] ? grouped(rotation(k, period.days, candles[k]!)) : null })).filter((x): x is { k: Zone; rot: Rotation } => !!x.rot);
  const first = rots[0]?.rot;
  const behindMine = first ? first.rows.filter((r) => r.gap <= -1).slice(-2) : [];
  const mine = [...new Set(behindMine.map((r) => r.app))].reduce((s, a) => s + (shares.get(a) ?? 0), 0);
  const words = (rot: Rotation, k: Zone) => `${periodWords(period.days, rot.to)}${both ? ` ${IN_ZONE[k]}` : ''}`;

  return (
    <section aria-label="Où va l’argent en ce moment" className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{locked && period.days === 1 ? 'Où va l’argent aujourd’hui' : 'Où va l’argent en ce moment'}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Chaque secteur comparé à tout le marché{both ? '' : ` (${ZONES[z].marketLabel})`}, d’après un fonds qui suit ce secteur</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {!both && (
            <div className="flex gap-1" role="group" aria-label="Zone">
              {(['europe', 'us'] as Zone[]).map((k) => <button key={k} type="button" aria-pressed={z === k} onClick={() => setZone(k)} className={btn(z === k)}>{ZONES[k].label}</button>)}
            </div>
          )}
          {!locked && <div className="flex gap-1" role="group" aria-label="Période">
            {PERIODS.filter((p) => !(noToday && p.days === 1)).map((p) => <button key={p.days} type="button" aria-pressed={period.days === p.days} onClick={() => setDays(p.days)} className={btn(period.days === p.days)}
              title={p.days === 1 ? 'Dernier cours contre la clôture de la séance d’avant (relu toutes les 15 min)' : undefined}>{p.label}</button>)}
          </div>}
        </div>
      </div>

      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Les cours des fonds sectoriels n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>}
      {!failed && !candles && <p className="mt-3 text-[13px] text-ink-muted">Lecture des cours des secteurs…</p>}
      {candles && !rots.length && !failed && <p className="mt-3 text-[13px] text-ink-muted">Pas assez de cours pour cette période.</p>}

      {first && (
        <>
          <div className="mt-3 rounded-lg bg-bg-hover/70 px-4 py-3">
            {rots.map(({ k, rot }) => <p key={k} className="text-[14px] font-semibold text-ink">{rotationSentence(rot, words(rot, k))}</p>)}
            {mine >= 5 && <p className="mt-0.5 text-[13px] text-ink-muted">Toi : {fr(mine, 0)}&nbsp;% de tes titres sont dans {behindMine.length > 1 ? 'les deux secteurs les plus en retard' : 'le secteur le plus en retard'}{both ? ' en Europe' : ''}.</p>}
          </div>
          <div className={both ? 'mt-2 grid gap-x-8 gap-y-4 md:grid-cols-2' : 'mt-2'}>
            {rots.map(({ k, rot }) => <RotationZone key={k} rot={rot} shares={shares} compact={both} title={both ? `${ZONES[k].label} · ${ZONES[k].marketLabel}` : undefined} />)}
          </div>
          <p className="mt-2 text-[11.5px] text-ink-faint">
            {period.days === 1 ? `Séance du ${day(first.to)} contre la clôture du ${day(first.from)}` : `Du ${day(first.from)} au ${day(first.to)}`} · cours Yahoo Finance des fonds {both ? 'iShares STOXX Europe 600 et SPDR' : z === 'europe' ? 'iShares STOXX Europe 600' : 'SPDR'} de chaque secteur{rots.flatMap((x) => x.rot.missing).length ? ` (${rots.flatMap((x) => x.rot.missing).join(', ')} : cours indisponible)` : ''}{both ? ' · ta part de chaque secteur au survol' : ''}{rots.some((x) => x.rot.rows.some((r) => r.members)) ? ' · en Europe, un grand secteur = moyenne simple de ses fonds (clique pour le détail)' : ''}. Une rotation se confirme sur plusieurs semaines : ni avis, ni conseil.
          </p>
        </>
      )}
    </section>
  );
}
