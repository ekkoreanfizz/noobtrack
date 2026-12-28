import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { buildRecap, moodOf, type MarketIndex } from '@/recap';
import { INDEX_QUERY } from '@/recapText';
import { useDaily } from '@/useDaily';
import { useIndices } from '@/useIndices';
import { MARKET_INDICES } from '@/marketIndices';
import BandIndices from '@/components/market/BandIndices';
import { useChosenIndices } from '@/useChosenIndices';
import { FIRST, eur0, fr } from '@/format';

/** The brown band, shared with « Marché de la semaine ». */
export const BAND_CLASS = 'rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7';
export const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
export const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
export const up = (v: number) => (v > 0.005 ? 'text-[#c9f0d6]' : v < -0.005 ? 'text-[#ffc9c2]' : 'text-[#f1e6da]');
const infoOf = (id: string) => MARKET_INDICES.find((x) => x.id === id);
/** Level of an index and its move, in points (or in dollars / euros for gold and bitcoin). Not for the world: it is read on an ETF (URTH), not on the index. */
function level(i: MarketIndex): string | null {
  if (!(i.price && i.price > 0) || i.changePercent === null || i.id === 'world') return null;
  const change = i.price - i.price / (1 + i.changePercent / 100);
  const unit = `\u00a0${infoOf(i.id)?.unit ?? 'pts'}`;
  const n = (v: number) => fr(v, i.price! < 100 ? 2 : 0);
  return `${n(i.price)}${unit} · ${change >= 0 ? '+' : '−'}${n(Math.abs(change))}`;
}

function sessionWords(iso: string | null): string {
  if (!iso) return 'La séance';
  const d = new Date(iso);
  const day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(...FIRST);
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  return d.toDateString() === new Date().toDateString() ? `La séance d’aujourd’hui · cours de ${time}` : `Dernière séance : ${day} (marchés fermés depuis)`;
}

/**
 * Band of « Marché du jour »: what your placements did today, the market's mood (VIX) and the indices of the day.
 * A click on an index asks why it moves (shown under the band, by `DailyRecap`).
 */
export default function SessionBand({ state, picked, onPick }: { state: AppState; picked: string | null; onPick: (id: string) => void }) {
  const chosen = useChosenIndices();
  const indices = useIndices(chosen);
  const daily = useDaily(state);
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const recap = daily && indices ? buildRecap(positions, state.holdings, daily, indices) : null;
  const idx = (id: string) => indices?.find((i) => i.id === id);
  const mood = moodOf(idx('vix')?.price ?? null);
  const ok = (i: MarketIndex | undefined): i is MarketIndex => !!i && typeof i.changePercent === 'number';
  const tiles = chosen.map(idx).filter(ok);
  const lines = recap?.lines.filter((l) => Number.isFinite(l.pct)) ?? [];
  const best = lines.length ? lines.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const worst = lines.length > 1 ? lines.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  const session = recap?.session ?? idx('cac')?.marketTime ?? null;

  const head = indices === null ? 'Lecture des cours…' : sessionWords(session);
  const tip = (i: MarketIndex) => (INDEX_QUERY[i.id] ? `Pourquoi ${infoOf(i.id)?.short ?? i.label} bouge aujourd’hui` : i.id === 'gold' ? 'Cours de l’or en dollars' : undefined);
  const gain = recap && recap.covered > 0 ? (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <span className="font-display num text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]">{signed(recap.dayEur)}</span>
      <span className={`num text-[17px] font-semibold ${up(recap.dayPct)}`}>{pct(recap.dayPct, 2)}</span>
    </div>
  ) : <p className="mt-2 text-[13px] text-[#e9dccd]">{positions.length ? 'Les cours de tes lignes n’ont pas encore été lus.' : 'Ajoute tes actions et tes ETF dans Investissements pour voir ta journée ici.'}</p>;

  return (
    <section aria-label="La séance" className={BAND_CLASS}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="text-[13px] text-[#e9dccd]">{head}</div>
          {gain}
          <div className="num mt-0.5 text-[13px] text-[#e9dccd]">tes placements sur la séance{mood && <> · ambiance du marché américain <b className="font-semibold text-white" title={mood.hint}>{mood.label}</b></>}</div>
        </div>
        {best && (
          <div className="num grid grid-cols-2 gap-x-8 text-[13px]">
            <div className="min-w-0" title={best.name}><div className="text-xs text-[#e9dccd]">Ta meilleure ligne</div><div className="max-w-[180px] truncate font-semibold">{best.name}</div><div className={`text-[17px] font-semibold ${up(best.pct)}`}>{pct(best.pct)}</div></div>
            {worst && <div className="min-w-0" title={worst.name}><div className="text-xs text-[#e9dccd]">Ta moins bonne</div><div className="max-w-[180px] truncate font-semibold">{worst.name}</div><div className={`text-[17px] font-semibold ${up(worst.pct)}`}>{pct(worst.pct)}</div></div>}
          </div>
        )}
      </div>
      <BandIndices title="Les indices du jour" hint={tiles.some((i) => INDEX_QUERY[i.id]) ? 'Clique sur un indice pour savoir pourquoi il bouge' : undefined}
        empty={indices !== null ? 'Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant.' : undefined}
        tile={(id) => {
          const i = idx(id);
          return ok(i) && (
            <button type="button" disabled={!INDEX_QUERY[i.id]} onClick={() => onPick(i.id)} aria-pressed={picked === i.id} title={tip(i)}
              className={`min-w-0 rounded-r-lg border-l-[3px] px-2 py-1.5 text-left ${i.changePercent! >= 0 ? 'border-[#9fdcb4]' : 'border-[#f2a99f]'} ${picked === i.id ? 'bg-white/20' : INDEX_QUERY[i.id] ? 'hover:bg-white/10' : 'cursor-default'}`}>
              <div className="truncate text-[13px] font-semibold">{infoOf(i.id)?.short ?? i.label}</div>
              <div className={`text-[20px] font-semibold leading-tight ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</div>
              {level(i) && <div className="text-[11px] leading-snug text-[#e0cfbd]">{level(i)}</div>}
            </button>
          );
        }} />
    </section>
  );
}
