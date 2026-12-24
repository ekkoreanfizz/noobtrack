import { BAND_CLASS } from '@/components/market/SessionBand';
import { dayMonth } from '@/chartDates';
import { SECTOR_FUNDS, SECTORS } from '@/sectorFunds';
import { listOf, namesOf, sectorSentence, type PeriodDef, type SectorView, type Verdict } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';
import type { SubLine } from '@/useSubSectors';
import { signed } from '@/components/sectors/RotationMap';

/** Band of « Secteurs »: the sentence of the period, then who stays ahead and who is dear or not. */
export default function SectorBand({ view, period, values, subs }: { subs: SubLine[] | null; view: SectorView; period: PeriodDef; values: ValueReading | null | undefined }) {
  const named = (names: string[]) => listOf(names.map((n) => SECTORS[n].named));
  const by = (v: Verdict) => named(view.lines.filter((l) => l.value?.verdict === v).sort((a, b) => Math.abs(b.value!.score) - Math.abs(a.value!.score)).map((l) => l.name));
  const value = (v: Verdict) => (values === undefined ? 'Lecture…' : view.lines.some((l) => l.value) ? by(v) : 'Pas lu pour l’instant');
  const cells = [['Toujours devant', named(namesOf(view, period.id, 'tete'))], ['Moins chers que d’habitude', value('bas')], ['Plus chers que d’habitude', value('haut')]];
  const inside = (subs ?? []).flatMap((l) => { const g = l.gaps[period.id]; return g ? [{ name: l.sub.name, gap: g.gap }] : []; }).sort((a, b) => b.gap - a.gap);
  const detail = inside.length >= 6 ? [{ title: 'Le plus devant', rows: inside.slice(0, 3) }, { title: 'Le plus derrière', rows: inside.slice(-3).reverse() }] : [];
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
      {detail.length > 0 && (
        <div className="num mt-4 rounded-xl border border-white/15 bg-white/[0.07] px-4 py-3 text-[13.5px]">
          <div className="mb-1 text-[12.5px] text-[#e9dccd]">Dans le détail, les sous-secteurs qui bougent le plus</div>
          <div className="grid gap-x-6 gap-y-1 md:grid-cols-2">
            {detail.map((d) => <p key={d.title}><span className="text-[#e9dccd]">{d.title} : </span>{d.rows.map((r, i) => <span key={r.name}>{i ? ' · ' : ''}{r.name} <b className={`font-semibold ${r.gap >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{signed(r.gap)}</b></span>)}</p>)}
          </div>
        </div>
      )}
    </section>
  );
}
