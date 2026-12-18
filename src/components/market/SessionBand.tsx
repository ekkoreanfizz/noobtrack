import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { buildRecap, moodOf, type MarketIndex } from '@/recap';
import { INDEX_QUERY } from '@/recapText';
import { useDaily } from '@/useDaily';
import { useIndices } from '@/useIndices';
import { eur0, fr } from '@/format';

const TILES = ['cac', 'stoxx', 'world', 'sp', 'nasdaq', 'gold', 'eurusd'];
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const up = (v: number) => (v > 0.005 ? 'text-[#c9f0d6]' : v < -0.005 ? 'text-[#ffc9c2]' : 'text-[#f1e6da]');
const MOOD = { ok: 'bg-[#c9f0d6]/20 text-[#c9f0d6]', mid: 'bg-white/10 text-[#f1e6da]', warn: 'bg-[#ffd8a8]/25 text-[#ffe2bf]', bad: 'bg-[#ffc9c2]/25 text-[#ffc9c2]' };

function sessionWords(iso: string | null): string {
  if (!iso) return 'La séance';
  const d = new Date(iso);
  const day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  return d.toDateString() === new Date().toDateString() ? `La séance d’aujourd’hui · cours de ${time}` : `Dernière séance : ${day} (marchés fermés depuis)`;
}

/**
 * Band of « Marché du jour »: what your placements did today, the market's mood (VIX) and the indices of the day.
 * A click on an index asks why it moves (shown under the band, by `DailyRecap`).
 */
export default function SessionBand({ state, picked, onPick }: { state: AppState; picked: string | null; onPick: (id: string) => void }) {
  const indices = useIndices();
  const daily = useDaily(state);
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const recap = daily && indices ? buildRecap(positions, state.holdings, daily, indices) : null;
  const idx = (id: string) => indices?.find((i) => i.id === id);
  const mood = moodOf(idx('vix')?.price ?? null);
  const tiles = TILES.map(idx).filter((i): i is MarketIndex => !!i && typeof i.changePercent === 'number');
  const session = recap?.session ?? idx('cac')?.marketTime ?? null;

  return (
    <section aria-label="La séance" className="grid gap-6 rounded-2xl border-[1.5px] border-[#4a3222] bg-[linear-gradient(135deg,#4a3222_0%,#6b4a32_60%,#7d5a3f_100%)] px-6 py-6 text-white shadow-[0_3px_0_#3a2618,0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">{indices === null ? 'Lecture des cours…' : sessionWords(session)}</div>
        {recap && recap.covered > 0 ? (
          <>
            <div className={`font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]`}>{signed(recap.dayEur)}</div>
            <div className="num mt-0.5 text-[13px] text-[#e9dccd]">tes placements sur la séance · <b className={`font-semibold ${up(recap.dayPct)}`}>{pct(recap.dayPct, 2)}</b></div>
          </>
        ) : (
          <p className="mt-2 text-[13px] text-[#e9dccd]">{positions.length ? 'Les cours de tes lignes n’ont pas encore été lus.' : 'Ajoute tes actions et tes ETF dans Investissements pour voir ta journée ici.'}</p>
        )}
        {mood && (
          <div className="mt-4 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 text-[13px]" title={mood.hint}>
            <div className="text-xs text-[#e9dccd]">Ambiance du marché</div>
            <div className="mt-1 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 font-semibold ${MOOD[mood.tone]}`}>{mood.label}</span><span className="text-xs text-[#e0cfbd]">{mood.hint}</span></div>
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-[#e9dccd]"><span>Les indices du jour</span>{tiles.some((i) => INDEX_QUERY[i.id]) && <span className="text-xs text-[#e0cfbd]">Clique sur un indice pour savoir pourquoi il bouge</span>}</div>
        {indices !== null && !tiles.length ? <p className="mt-4 text-[13px] text-[#e9dccd]">Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant.</p> : (
          <div className="num mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {tiles.map((i) => {
              const can = !!INDEX_QUERY[i.id];
              const on = picked === i.id;
              return (
                <button key={i.id} type="button" disabled={!can} onClick={() => onPick(i.id)} aria-pressed={on}
                  title={can ? `Pourquoi ${i.label} bouge aujourd’hui` : i.id === 'gold' ? 'Cours de l’or en dollars' : undefined}
                  className={`rounded-xl border px-3.5 py-2.5 text-left ${on ? 'border-white bg-white/20' : 'border-white/15 bg-white/[0.08]'} ${can ? 'hover:bg-white/15' : 'cursor-default'}`}>
                  <div className="truncate text-xs text-[#e9dccd]">{i.label}</div>
                  <div className={`mt-0.5 text-[19px] font-semibold ${i.id === 'eurusd' ? 'text-white' : up(i.changePercent!)}`}>
                    {i.id === 'eurusd' && i.price ? <>{fr(i.price, 3)} <span className={`text-[12px] ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</span></> : pct(i.changePercent!)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
