import { BAND_CLASS } from '@/components/market/SessionBand';
import { dayMonth } from '@/chartDates';
import { SECTOR_FUNDS } from '@/sectorFunds';
import { listOf, namesOf, sectorSentence, type PeriodDef, type SectorView } from '@/sectorMoves';
import { mockBreadth } from '@/breadth';
import { fr } from '@/format';

/** Band of « Secteurs »: the sentence of the period, then who stays ahead and who is dear or not. */
export default function SectorBand({ view, period }: { view: SectorView; period: PeriodDef }) {
  const out = namesOf(view, period.id, 'sort').length, HOW = ['', '', '', '', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze'];
  // Past three names the list says less than the count: the table right below has them.
  const full = sectorSentence(view, period.id), sentence = out > 3 ? `${full.slice(0, full.indexOf('.') + 1)} ${HOW[out]} secteurs décrochent.` : full;
  const wide = mockBreadth(view.zone), ix = wide?.index, five = ix ? ix.lead.reduce((s, [, x]) => s + x, 0) : 0;
  return (
    <section aria-label="Les secteurs en bref" className={BAND_CLASS}>
      <div className="text-[13px] text-[#e9dccd]">{SECTOR_FUNDS[view.zone].label} · {period.now} contre {period.before} · cours du {dayMonth(view.last)}</div>
      <div className={ix ? 'mt-1.5 grid gap-x-8 gap-y-3 lg:grid-cols-[1fr_1.15fr]' : 'mt-1.5'}>
        <div>
          <p className="text-[20px] font-semibold leading-snug">{sentence}</p>
          {ix && <p className="num mt-1 text-[14px] text-[#f3e9de]">Le S&amp;P 500 {ix.pct >= 0 ? 'gagne' : 'perd'} {fr(Math.abs(ix.pct), 1)}{'\u00a0'}% sur la période.</p>}
        </div>
        {ix && (
          <div className="num text-[13.5px]">
            <div className="flex items-baseline justify-between">
              <span><b className="font-semibold text-white">{ix.up} actions montent</b></span>
              <span><b className="font-semibold text-white">{ix.down} baissent</b></span>
            </div>
            <div className="my-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full"><i className="bg-[#f0dfc8]" style={{ flex: ix.up }} /><i className="bg-white/25" style={{ flex: ix.down }} /></div>
            <p className="text-[#f3e9de]">{listOf(ix.lead.map(([t]) => wide!.names[t] ?? t))} : {fr(five, 1)} des {fr(ix.pct, 1)} points de hausse.</p>
          </div>
        )}
      </div>
    </section>
  );
}
