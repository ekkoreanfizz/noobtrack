import { useState, type ReactNode } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { fr } from '@/format';
import { FALLS, FAMILY_HINT, MARKET, SECTORS } from '@/sectorFunds';
import { MOVE_LABEL, VERDICT_LABEL, type PeriodDef, type SectorLine, type SectorView, type Verdict } from '@/sectorMoves';
import type { ValueReading } from '@/useSectors';
import type { SubLine } from '@/useSubSectors';
import SubBars from '@/components/sectors/SubBars';
import SectorCurve from '@/components/sectors/SectorCurve';
import { signed } from '@/components/sectors/RotationMap';

const PILL: Record<Verdict, string> = {
  bas: 'border-accent-blue/40 bg-accent-blue/15 font-semibold text-ink', haut: 'border-accent-amber/40 bg-accent-amber/15 font-semibold text-ink',
  mixte: 'border-dashed border-line-strong text-ink', normal: 'border-line-strong text-ink-muted',
};
export const VERDICT_HINT: Record<Verdict, string> = {
  bas: 'Ses deux repères (prix / bénéfices et prix / valeur comptable), comparés au marché, sont sous leur niveau des dernières années',
  haut: 'Ses deux repères (prix / bénéfices et prix / valeur comptable), comparés au marché, sont au-dessus de leur niveau des dernières années',
  mixte: 'Un repère s’éloigne de son niveau habituel, l’autre non : on ne peut pas trancher',
  normal: 'Ses repères, comparés au marché, sont proches de leur niveau des dernières années',
};

function Tile({ title, children, sub }: { title: string; children: ReactNode; sub: string }) {
  return (
    <div className="rounded-[10px] bg-bg-hover/50 px-3 py-2 text-xs text-ink-muted">
      <div>{title}</div>
      <div className="font-semibold text-ink">{children}</div>
      <div>{sub}</div>
    </div>
  );
}

/** One sector: its two valuation figures, its movement, its curve against the market, what is in it. */
export default function SectorSheet({ view, period, line, values, subs, onPick }: { subs: SubLine[] | null; view: SectorView; period: PeriodDef; line: SectorLine; values: ValueReading | null | undefined; onPick: (n: string) => void }) {
  const info = SECTORS[line.name], g = line.gaps[period.id], v = values?.values[line.name], m = values?.values[MARKET];
  const [subName, setSub] = useState<string | null>(null);
  const mine = subs?.filter((l) => l.sector === line.name) ?? null, sub = mine?.find((l) => l.sub.name === subName);
  const [fall, whole] = [FALLS[view.zone][line.name], FALLS[view.zone][MARKET]];
  const num = (x: number | null | undefined) => (x ? fr(x, 1) : values === undefined ? '…' : 'non lu');
  return (
    <section aria-label={`Fiche du secteur ${info.short}`} className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select aria-label="Secteur" value={line.name} onChange={(e) => onPick(e.target.value)} className="rounded-[10px] border border-line-strong bg-bg-input px-2 py-1 text-[17px] font-semibold text-ink">
          {view.lines.map((l) => <option key={l.name} value={l.name}>{SECTORS[l.name].short}</option>)}
        </select>
        {line.value && <span title={VERDICT_HINT[line.value.verdict]} className={`rounded-full border px-2.5 py-0.5 text-xs ${PILL[line.value.verdict]}`}>{VERDICT_LABEL[line.value.verdict]}</span>}
      </div>
      <p className="mt-0.5 text-[13px] text-ink-muted">Secteur {info.family} : {FAMILY_HINT[info.family]}</p>
      <div className="num my-3 grid grid-cols-3 gap-2.5">
        <Tile title="Prix / bénéfices attendus" sub={`marché ${num(m?.forward)}`}><span className="text-[17px]">{num(v?.forward)}</span></Tile>
        <Tile title="Prix / valeur comptable" sub={`marché ${num(m?.book)}`}><span className="text-[17px]">{num(v?.book)}</span></Tile>
        <Tile title="Mouvement" sub={g ? `${signed(g.gap)} pts ${period.now}` : ''}><span className="text-[15px]">{g ? MOVE_LABEL[g.move] : '—'}</span></Tile>
      </div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-[13px] font-semibold text-ink">Ce qu’il y a dedans, {period.now}</h3>
        <span className="text-[11.5px] text-ink-muted">écart avec le marché, en points</span>
      </div>
      <SubBars subs={mine} period={period} picked={sub ? subName : null} onPick={setSub} />
      <h3 className="mb-1 mt-3 text-[13px] font-semibold text-ink">{sub ? sub.sub.name : 'Le secteur'} et le marché {period.now}</h3>
      <SectorCurve pts={sub ? sub.pts : line.pts} market={view.market} period={period} name={sub ? sub.sub.name : info.short} />
      {sub && <p className="mt-1 text-[12px] text-ink-muted">D’après : {sub.sub.label}.</p>}
      <p className="mt-2 text-[13px] text-ink"><b className="font-semibold">Ce qui le fait bouger :</b> {info.moves}.</p>
      <p className="mt-2 text-[13px] text-ink"><b className="font-semibold">Dans les baisses :</b> {fall[0]}{'\u00a0'}% de chute en 2020 (marché {whole[0]}{'\u00a0'}%), {fall[1]}{'\u00a0'}% en 2022 (marché {whole[1]}{'\u00a0'}%).</p>
      {line.name === 'Énergie' && line.value?.verdict === 'bas' && <p className="mt-2.5 rounded-[10px] bg-warn-bg px-3.5 py-2.5 text-[13px] text-ink">Un prix bas face aux bénéfices ne suffit pas : ce sont des bénéfices attendus. Si le pétrole baisse, ils baissent aussi.</p>}
    </section>
  );
}
