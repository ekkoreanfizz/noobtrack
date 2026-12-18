import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { buildRecap, moodOf, type MarketIndex } from '@/recap';
import { INDEX_QUERY } from '@/recapText';
import { useDaily } from '@/useDaily';
import { useIndices } from '@/useIndices';
import { eur0, fr } from '@/format';

/** Short names: the zone is already the column's title. */
const SHORT: Record<string, string> = { china: 'Shanghai', kospi: 'KOSPI', world: 'MSCI World' };
const GROUPS = [
  { label: 'Europe', ids: ['cac', 'stoxx'] },
  { label: 'États-Unis', ids: ['sp', 'nasdaq'] },
  { label: 'Asie', ids: ['china', 'kospi'] },
  { label: 'Or et Bitcoin', ids: ['gold', 'btc'] },
];
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const up = (v: number) => (v > 0.005 ? 'text-[#c9f0d6]' : v < -0.005 ? 'text-[#ffc9c2]' : 'text-[#f1e6da]');
/** Level of an index and its move, in points (or in dollars / euros for gold and bitcoin). Not for the world: it is read on an ETF (URTH), not on the index. */
function level(i: MarketIndex): string | null {
  if (!(i.price && i.price > 0) || i.changePercent === null || i.id === 'world') return null;
  const change = i.price - i.price / (1 + i.changePercent / 100);
  const unit = i.id === 'gold' ? '\u00a0$' : i.id === 'btc' ? '\u00a0€' : '\u00a0pts';
  const n = (v: number) => fr(v, i.price! < 100 ? 2 : 0);
  return `${n(i.price)}${unit} · ${change >= 0 ? '+' : '−'}${n(Math.abs(change))}`;
}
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
  const variant = (() => { try { return localStorage.getItem('noobtrack-bandeau-essai') ?? 'A'; } catch { return 'A'; } })();
  const indices = useIndices();
  const daily = useDaily(state);
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const recap = daily && indices ? buildRecap(positions, state.holdings, daily, indices) : null;
  const idx = (id: string) => indices?.find((i) => i.id === id);
  const mood = moodOf(idx('vix')?.price ?? null);
  const ok = (i: MarketIndex | undefined): i is MarketIndex => !!i && typeof i.changePercent === 'number';
  const groups = GROUPS.map((g) => ({ ...g, tiles: g.ids.map(idx).filter(ok) })).filter((g) => g.tiles.length);
  const tiles = groups.flatMap((g) => g.tiles);
  const lines = recap?.lines.filter((l) => Number.isFinite(l.pct)) ?? [];
  const best = lines.length ? lines.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const worst = lines.length > 1 ? lines.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  const cac = idx('cac');
  const gap = recap && recap.covered > 0 && cac?.changePercent != null ? recap.dayPct - cac.changePercent : null;
  const session = recap?.session ?? idx('cac')?.marketTime ?? null;

  const BAND = 'rounded-2xl border-[1.5px] border-[#4a3222] bg-[linear-gradient(135deg,#4a3222_0%,#6b4a32_60%,#7d5a3f_100%)] px-6 py-6 text-white shadow-[0_3px_0_#3a2618,0_8px_20px_rgb(43_33_24/0.13)] sm:px-7';
  const head = indices === null ? 'Lecture des cours…' : sessionWords(session);
  const compare = gap !== null ? (Math.abs(gap) < 0.05 ? 'comme le CAC 40' : `${gap > 0 ? 'mieux' : 'moins bien'} que le CAC 40 (${gap > 0 ? '+' : '−'}${fr(Math.abs(gap), 1)}\u00a0pt)`) : null;
  const tip = (i: MarketIndex) => (INDEX_QUERY[i.id] ? `Pourquoi ${i.label} bouge aujourd’hui` : i.id === 'gold' ? 'Cours de l’or en dollars' : undefined);
  const empty = indices !== null && !tiles.length;
  const gain = recap && recap.covered > 0 ? (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <span className="font-display num text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]">{signed(recap.dayEur)}</span>
      <span className={`num text-[17px] font-semibold ${up(recap.dayPct)}`}>{pct(recap.dayPct, 2)}</span>
    </div>
  ) : <p className="mt-2 text-[13px] text-[#e9dccd]">{positions.length ? 'Les cours de tes lignes n’ont pas encore été lus.' : 'Ajoute tes actions et tes ETF dans Investissements pour voir ta journée ici.'}</p>;

  if (variant.startsWith('A')) return (
    <section aria-label="La séance" className={BAND}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="text-[13px] text-[#e9dccd]">{head}</div>
          {gain}
          <div className="num mt-0.5 text-[13px] text-[#e9dccd]">tes placements sur la séance{compare && <> · <b className={`font-semibold ${up(gap!)}`}>{compare}</b></>}{mood && <> · marché <b className="font-semibold text-white" title={mood.hint}>{mood.label}</b></>}</div>
        </div>
        {best && (
          <div className="num grid grid-cols-2 gap-x-8 text-[13px]">
            <div className="min-w-0" title={best.name}><div className="text-xs text-[#e9dccd]">Ta meilleure ligne</div><div className="max-w-[180px] truncate font-semibold">{best.name}</div><div className={`text-[17px] font-semibold ${up(best.pct)}`}>{pct(best.pct)}</div></div>
            {worst && <div className="min-w-0" title={worst.name}><div className="text-xs text-[#e9dccd]">Ta moins bonne</div><div className="max-w-[180px] truncate font-semibold">{worst.name}</div><div className={`text-[17px] font-semibold ${up(worst.pct)}`}>{pct(worst.pct)}</div></div>}
          </div>
        )}
      </div>
      <div className="mt-5 border-t border-white/15 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-[#e9dccd]"><span>Les indices du jour</span>{tiles.some((i) => INDEX_QUERY[i.id]) && <span className="text-xs text-[#e0cfbd]">Clique sur un indice pour savoir pourquoi il bouge</span>}</div>
        {empty ? <p className="mt-3 text-[13px] text-[#e9dccd]">Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant.</p> : variant === 'A2' ? (
          <div className="num mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
            {groups.flatMap((g) => g.tiles.map((i) => (
              <button key={i.id} type="button" disabled={!INDEX_QUERY[i.id]} onClick={() => onPick(i.id)} aria-pressed={picked === i.id} title={tip(i)}
                className={`min-w-0 rounded-xl border px-3 py-2.5 text-left ${picked === i.id ? 'border-white bg-white/20' : 'border-white/15 bg-white/[0.08]'} ${INDEX_QUERY[i.id] ? 'hover:bg-white/15' : 'cursor-default'}`}>
                <div className="truncate text-[10.5px] uppercase tracking-[0.06em] text-[#e0cfbd]">{g.label}</div>
                <div className="truncate text-[13px] font-semibold">{SHORT[i.id] ?? i.label}</div>
                <div className={`mt-1 text-[20px] font-semibold leading-tight ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</div>
                {level(i) && <div className="truncate text-[11px] text-[#e0cfbd]">{level(i)}</div>}
              </button>
            )))}
          </div>
        ) : (
          <div className={`num mt-3 grid grid-cols-2 md:grid-cols-4 ${variant === 'A1' ? 'gap-2.5' : 'gap-y-4'}`}>
            {groups.map((g, gi) => (
              <div key={g.label} className={`min-w-0 ${variant === 'A1' ? 'rounded-xl border border-white/15 bg-white/[0.07] px-2 pb-2 pt-2.5' : variant === 'A3' ? 'px-2' : `border-white/15 ${['pr-3', 'border-l px-3', 'pr-3 md:border-l md:px-3', 'border-l px-3'][gi] ?? ''}`}`}>
                <div className={`mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#e0cfbd] ${variant === 'A1' ? 'px-2' : variant === 'A3' ? 'border-b border-white/20 pb-1.5' : ''}`}>{g.label}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {g.tiles.map((i) => (
                    <button key={i.id} type="button" disabled={!INDEX_QUERY[i.id]} onClick={() => onPick(i.id)} aria-pressed={picked === i.id} title={tip(i)}
                      className={`min-w-0 rounded-lg px-2 py-1.5 text-left ${variant === 'A3' ? `border-l-[3px] ${i.changePercent! >= 0 ? 'border-[#9fdcb4]' : 'border-[#f2a99f]'} rounded-l-none bg-white/[0.07]` : ''} ${picked === i.id ? 'bg-white/20' : INDEX_QUERY[i.id] ? 'hover:bg-white/10' : 'cursor-default'}`}>
                      <div className="truncate text-[13px] font-semibold">{SHORT[i.id] ?? i.label}</div>
                      <div className={`text-[20px] font-semibold leading-tight ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</div>
                      {level(i) && <div className="truncate text-[11px] text-[#e0cfbd]">{level(i)}</div>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );

  if (variant === 'B') return (
    <section aria-label="La séance" className={`${BAND} grid items-stretch gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]`}>
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{head}</div>
        {gain}
        <div className="num mt-0.5 text-[13px] text-[#e9dccd]">tes placements sur la séance</div>
        <div className="num mt-auto flex flex-col gap-1.5 border-t border-white/15 pt-3 text-[13px]">
          {compare && <div className="flex justify-between gap-3"><span className="text-[#e9dccd]">Face au CAC 40</span><b className={`font-semibold ${up(gap!)}`}>{compare.replace(' que le CAC 40', '')}</b></div>}
          {mood && <div className="flex justify-between gap-3" title={mood.hint}><span className="text-[#e9dccd]">Ambiance du marché</span><b className="font-semibold">{mood.label}</b></div>}
          {best && <div className="flex justify-between gap-3"><span className="truncate text-[#e9dccd]">Meilleure : {best.name}</span><b className={`font-semibold ${up(best.pct)}`}>{pct(best.pct)}</b></div>}
          {worst && <div className="flex justify-between gap-3"><span className="truncate text-[#e9dccd]">Moins bonne : {worst.name}</span><b className={`font-semibold ${up(worst.pct)}`}>{pct(worst.pct)}</b></div>}
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-[#e9dccd]"><span>Les indices du jour</span>{tiles.some((i) => INDEX_QUERY[i.id]) && <span className="text-xs text-[#e0cfbd]">Clique sur un indice pour savoir pourquoi il bouge</span>}</div>
        {empty ? <p className="mt-3 text-[13px] text-[#e9dccd]">Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant.</p> : (
          <div className="num mt-3 grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
            {groups.flatMap((g) => g.tiles.map((i) => (
              <button key={i.id} type="button" disabled={!INDEX_QUERY[i.id]} onClick={() => onPick(i.id)} aria-pressed={picked === i.id} title={tip(i)}
                className={`flex min-w-0 flex-col justify-between rounded-xl border px-3.5 py-3 text-left ${picked === i.id ? 'border-white bg-white/20' : 'border-white/15 bg-white/[0.08]'} ${INDEX_QUERY[i.id] ? 'hover:bg-white/15' : 'cursor-default'}`}>
                <div className="text-[11px] uppercase tracking-[0.06em] text-[#e0cfbd]">{g.label}</div>
                <div className="truncate text-[13px] font-semibold">{SHORT[i.id] ?? i.label}</div>
                <div className={`mt-1 text-[21px] font-semibold leading-tight ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</div>
                {level(i) && <div className="truncate text-[11.5px] text-[#e0cfbd]">{level(i)}</div>}
              </button>
            )))}
          </div>
        )}
      </div>
    </section>
  );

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
        {(gap !== null || mood) && (
          <div className="num mt-2 flex flex-wrap gap-1.5 text-[12.5px]">
            {gap !== null && <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${up(gap)}`} title="Ta variation du jour comparée à celle du CAC 40">{Math.abs(gap) < 0.05 ? 'comme le CAC 40' : `${gap > 0 ? 'mieux' : 'moins bien'} que le CAC 40 (${gap > 0 ? '+' : '−'}${fr(Math.abs(gap), 1)}\u00a0pt)`}</span>}
            {mood && <span className={`rounded-full px-2.5 py-0.5 font-semibold ${MOOD[mood.tone]}`} title={mood.hint}>marché {mood.label}</span>}
          </div>
        )}
        {best && (
          <div className="num mt-4 grid grid-cols-2 gap-2.5">
            <div className="min-w-0 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title={best.name}><div className="text-xs text-[#e9dccd]">Ta meilleure ligne</div><div className="truncate text-[13px] font-semibold">{best.name}</div><div className={`text-[15px] font-semibold ${up(best.pct)}`}>{pct(best.pct)}</div></div>
            {worst && <div className="min-w-0 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title={worst.name}><div className="text-xs text-[#e9dccd]">Ta moins bonne</div><div className="truncate text-[13px] font-semibold">{worst.name}</div><div className={`text-[15px] font-semibold ${up(worst.pct)}`}>{pct(worst.pct)}</div></div>}
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-[#e9dccd]"><span>Les indices du jour</span>{tiles.some((i) => INDEX_QUERY[i.id]) && <span className="text-xs text-[#e0cfbd]">Clique sur un indice pour savoir pourquoi il bouge</span>}</div>
        {indices !== null && !tiles.length ? <p className="mt-4 text-[13px] text-[#e9dccd]">Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant.</p> : (
          <div className="num mt-3 grid grid-cols-2 gap-x-2.5 gap-y-3 xl:grid-cols-4">
            {groups.map((g) => (
              <div key={g.label} className="flex min-w-0 flex-col gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#e0cfbd]">{g.label}</div>
                {g.tiles.map((i) => {
                  const can = !!INDEX_QUERY[i.id];
                  const on = picked === i.id;
                  return (
                    <button key={i.id} type="button" disabled={!can} onClick={() => onPick(i.id)} aria-pressed={on}
                      title={can ? `Pourquoi ${i.label} bouge aujourd’hui` : i.id === 'gold' ? 'Cours de l’or en dollars' : i.id === 'world' ? 'Lu sur l’ETF iShares MSCI World (URTH), en dollars' : undefined}
                      className={`rounded-xl border px-3 py-2 text-left ${on ? 'border-white bg-white/20' : 'border-white/15 bg-white/[0.08]'} ${can ? 'hover:bg-white/15' : 'cursor-default'}`}>
                      <div className="flex items-baseline justify-between gap-2"><span className="truncate text-xs text-[#e9dccd]">{SHORT[i.id] ?? i.label}</span><span className={`text-[15px] font-semibold ${up(i.changePercent!)}`}>{pct(i.changePercent!)}</span></div>
                      {level(i) && <div className="mt-0.5 text-[11.5px] text-[#e0cfbd]">{level(i)}</div>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
