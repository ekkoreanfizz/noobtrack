import { BAND_CLASS } from '@/components/market/SessionBand';
import { carriers, type Breadth } from '@/breadth';
import { dayMonth } from '@/chartDates';
import { fr } from '@/format';
import { SECTOR_FUNDS, SECTORS } from '@/sectorFunds';
import { listOf, sectorCurve, sectorSentence, type PeriodDef, type SectorView, type Verdict } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';
import type { DayMoves } from '@/useDayMoves';
import { signed } from '@/components/sectors/RotationMap';

/** « En tête : l'énergie (+0,9). En queue : l'immobilier (−0,3). » */
function daySentence(day: DayMoves): string {
  const l = [...day.big].sort((a, b) => b[1] - a[1]), of = ([n, g]: [string, number]) => `${SECTORS[n].named} (${signed(g)})`;
  return `En tête : ${of(l[0])}. En queue : ${of(l[l.length - 1])}.`;
}

/**
 * Band of « Secteurs »: the sentence of the period and what the market did. On the right, how many shares go up
 * (`wide`: undefined while it is read); without it (Europe, or not read), who is dear or not.
 */
export default function SectorBand({ view, period, values, wide, day }: { view: SectorView; period: PeriodDef; values: ValueReading | null | undefined; wide: Breadth | null | undefined; day: DayMoves | null }) {
  const by = (v: Verdict) => (values === undefined ? 'Lecture…' : view.lines.some((l) => l.value)
    ? listOf(view.lines.filter((l) => l.value?.verdict === v).sort((a, b) => Math.abs(b.value!.score) - Math.abs(a.value!.score)).map((l) => SECTORS[l.name].named)) : 'Pas lu pour l’instant');
  const market = day ? day.pct : sectorCurve(view.market, view.market, period.days).pop()?.market, flat = market !== undefined && Math.abs(market) < 0.05;
  const who = view.zone === 'us' ? 'Le S&P 500' : 'Le marché européen', text = wide ? carriers(wide) : null;
  return (
    <section aria-label="Les secteurs en bref" className={BAND_CLASS}>
      <div className="text-[13px] text-[#e9dccd]">{SECTOR_FUNDS[view.zone].label} · {day ? `séance du ${dayMonth(day.date)} · points d’écart avec le marché` : `${period.now} contre ${period.before} · cours du ${dayMonth(view.last)}`}</div>
      <div className="mt-1.5 grid gap-x-8 gap-y-3 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <p className="text-[20px] font-semibold leading-snug">{day ? daySentence(day) : sectorSentence(view, period.id)}</p>
          {market !== undefined && <p className="num mt-1 text-[14px] text-[#f3e9de]">{flat ? `${who} n’a presque pas bougé` : `${who} ${market > 0 ? 'gagne' : 'perd'} ${fr(Math.abs(market), 1)}\u00a0%`} {period.now}.</p>}
        </div>
        {wide === undefined ? <p className="self-center text-[13px] text-[#e9dccd]">Lecture des 500 actions…</p> : wide ? (
          <div className="num text-[13.5px]">
            <div className="flex items-baseline justify-between font-semibold"><span>{wide.up} actions montent</span><span>{wide.down} baissent</span></div>
            <div className="my-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true"><i className="bg-[#f0dfc8]" style={{ flex: wide.up }} /><i className="bg-white/25" style={{ flex: wide.down }} /></div>
            {text && <p className="text-[#f3e9de]">{text}</p>}
          </div>
        ) : (
          <dl className="grid gap-x-5 gap-y-3 self-start sm:grid-cols-2">
            {([['Moins chers que d’habitude', 'bas'], ['Plus chers que d’habitude', 'haut']] as [string, Verdict][]).map(([title, v]) => (
              <div key={v} className="border-t border-white/25 pt-2"><dt className="text-[12.5px] text-[#e9dccd]">{title}</dt><dd className="text-[13.5px]">{by(v)}</dd></div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
