import { BAND_CLASS } from '@/components/market/SessionBand';
import { dayMonth } from '@/chartDates';
import { SECTOR_FUNDS, SECTORS } from '@/sectorFunds';
import { listOf, namesOf, sectorSentence, type PeriodDef, type SectorView, type Verdict } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';

/** Band of « Secteurs »: the sentence of the period, then who stays ahead and who is dear or not. */
export default function SectorBand({ view, period, values }: { view: SectorView; period: PeriodDef; values: ValueReading | null | undefined }) {
  const named = (names: string[]) => listOf(names.map((n) => SECTORS[n].named));
  const by = (v: Verdict) => named(view.lines.filter((l) => l.value?.verdict === v).sort((a, b) => Math.abs(b.value!.score) - Math.abs(a.value!.score)).map((l) => l.name));
  const value = (v: Verdict) => (values === undefined ? 'Lecture…' : view.lines.some((l) => l.value) ? by(v) : 'Pas lu pour l’instant');
  const cells = [['Toujours devant', named(namesOf(view, period.id, 'tete'))], ['Moins chers que d’habitude', value('bas')], ['Plus chers que d’habitude', value('haut')]];
  return (
    <section aria-label="Les secteurs en bref" className={BAND_CLASS}>
      <div className="text-[13px] text-[#e9dccd]">{SECTOR_FUNDS[view.zone].label} · {period.now} contre {period.before} · cours du {dayMonth(view.last)}</div>
      <p className="mt-1.5 text-[20px] font-semibold leading-snug">{sectorSentence(view, period.id)}</p>
      <dl className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-3">
        {cells.map(([title, text]) => (
          <div key={title} className="border-t border-white/25 pt-2">
            <dt className="text-[12.5px] text-[#e9dccd]">{title}</dt>
            <dd className="text-[13.5px]">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
