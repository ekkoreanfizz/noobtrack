import type { Week } from '@/weekSummary';
import { BAND_CLASS, GROUPS, SHORT, pct, signed, up } from '@/components/market/SessionBand';
import { FIRST, fr } from '@/format';

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(...FIRST);
type Idx = Week['indices'][number];
/** Level and move over the week, in points (dollars for gold, euros for bitcoin). */
function level(i: Idx): string {
  const change = i.last - i.last / (1 + i.pct / 100);
  const unit = i.id === 'gold' ? '\u00a0$' : i.id === 'btc' ? '\u00a0€' : '\u00a0pts';
  const n = (v: number) => fr(v, i.last < 100 ? 2 : 0);
  return `${n(i.last)}${unit} · ${change >= 0 ? '+' : '−'}${n(Math.abs(change))}`;
}

/** Band of « Marché de la semaine »: what the placements did since Monday, the best and worst lines, the indices of the week. */
export default function WeekBand({ week, failed, hasLines }: { week: Week | null; failed: boolean; hasLines: boolean }) {
  const mine = week?.gain ?? week?.estimate ?? null;
  const best = week?.lines[0];
  const worst = week && week.lines.length > 1 ? week.lines[week.lines.length - 1] : undefined;
  const groups = GROUPS.map((g) => ({ ...g, tiles: g.ids.map((id) => week?.indices.find((i) => i.id === id)).filter((i): i is Idx => !!i) })).filter((g) => g.tiles.length);
  const head = failed ? 'La semaine' : !week ? 'Lecture des cours de la semaine…'
    : `Ta semaine${week.monday && week.to ? ` · du ${day(week.monday)} au ${day(week.to)}` : ''}`;
  return (
    <section aria-label="La semaine" className={BAND_CLASS}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="text-[13px] text-[#e9dccd]" title={week?.from ? `Comparé à la clôture du ${day(week.from)}` : undefined}>{head}</div>
          {mine ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-display num text-[40px] font-semibold leading-tight tracking-tight sm:text-[46px]">{signed(mine.eur)}</span>
                {mine.pct !== null && <span className={`num text-[17px] font-semibold ${up(mine.pct)}`}>{pct(mine.pct, 2)}</span>}
              </div>
              <div className="mt-0.5 text-[13px] text-[#e9dccd]"
                title={week?.gain ? 'D’après les jours notés par l’appli, ventes et dividendes compris.' : 'L’appli n’a pas de jour noté juste avant lundi : estimation sur tes lignes d’aujourd’hui, sans les achats et ventes de la semaine.'}>
                {week?.gain ? 'tes placements depuis lundi, sans compter l’argent ajouté' : 'tes placements depuis lundi (estimation sur tes lignes)'}
              </div>
            </>
          ) : <p className="mt-2 text-[13px] text-[#e9dccd]">{failed ? 'Les cours de la semaine n’ont pas pu être lus (connexion ou Yahoo Finance indisponible). Réessaie plus tard.'
            : hasLines ? 'Les cours de tes lignes ne sont pas encore lus.' : 'Ajoute tes actions et tes ETF dans Investissements pour voir ta semaine ici.'}</p>}
        </div>
        {best && (
          <div className="num grid grid-cols-2 gap-x-8 text-[13px]">
            <div className="min-w-0" title={best.name}><div className="text-xs text-[#e9dccd]">Ta meilleure ligne</div><div className="max-w-[180px] truncate font-semibold">{best.name}</div><div className={`text-[17px] font-semibold ${up(best.pct)}`}>{pct(best.pct)}</div></div>
            {worst && <div className="min-w-0" title={worst.name}><div className="text-xs text-[#e9dccd]">Ta moins bonne</div><div className="max-w-[180px] truncate font-semibold">{worst.name}</div><div className={`text-[17px] font-semibold ${up(worst.pct)}`}>{pct(worst.pct)}</div></div>}
          </div>
        )}
      </div>
      {groups.length > 0 && (
        <div className="mt-5 border-t border-white/15 pt-4">
          <div className="text-[13px] text-[#e9dccd]">Les indices depuis lundi</div>
          <div className="num mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {groups.map((g) => (
              <div key={g.label} className="min-w-0 rounded-xl border border-white/15 bg-white/[0.07] px-2 pb-2 pt-2.5">
                <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#e0cfbd]">{g.label}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {g.tiles.map((i) => (
                    <div key={i.id} className={`min-w-0 rounded-r-lg border-l-[3px] px-2 py-1.5 ${i.pct >= 0 ? 'border-[#9fdcb4]' : 'border-[#f2a99f]'}`}>
                      <div className="truncate text-[13px] font-semibold">{SHORT[i.id] ?? i.label}</div>
                      <div className={`text-[20px] font-semibold leading-tight ${up(i.pct)}`}>{pct(i.pct)}</div>
                      <div className="text-[11px] leading-snug text-[#e0cfbd]">{level(i)}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
