import type { ReactNode } from 'react';
import type { Verdict } from '@/glance';
import type { TitleData } from '@/titleChart/data';
import type { TitleEngine } from '@/titleChart/engine';
import type { Whose } from '@/titleChart/compare';
import type { Valuation } from '@/useValuation';
import { edited } from '@/titleChart/reading';
import { colored } from '@/titleChart/zoneInk';
import { day, nf } from '@/titleChart/text';
import { DOT } from '@/components/analysis/SheetTabs';
import ChartTiles from '@/components/analysis/chart/ChartTiles';

export const WHOSE: Record<Whose, string> = { Tino: 'Tracés de Tino', Appli: 'Tracés de l’appli', 'Les deux': 'Comparer les deux' };

/** On the right of the chart in a sheet: the price, `children`, then what holds the price and what stops it, one line each. */
export default function ChartAside({ data, e, seen, unit, ccyNote, valuation, verdict, children }: { data: TitleData; e: TitleEngine | null; seen: TitleData['video'] | TitleData['band']; unit: string; ccyNote: string; valuation?: Valuation; verdict?: Verdict; children: ReactNode }) {
  const from = seen && `Vue par Tino, vidéo ${seen.video ? `du ${day(seen.date)}` : `de ${day(seen.date, { month: 'long', year: 'numeric' })}`}. `;
  return (
    <aside className="num order-2 flex w-full md:w-[304px] shrink-0 flex-col gap-5 rounded-xl border border-line bg-bg-card px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <b className="text-[30px] font-semibold leading-tight text-ink">{nf(data.last[4])}{unit}</b>
        {verdict && <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-ink" title={verdict.why}><i aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[verdict.tone]}`} />{verdict.word}</span>}
        {ccyNote && <span className="w-full text-[12px] text-ink-muted">{ccyNote.trim()}</span>}
      </div>
      {children}
      <div className="border-t border-line pt-4">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <h3 className="whitespace-nowrap text-[14px] font-semibold text-ink">Soutiens et plafonds</h3>
          {e?.long && seen && <select aria-label="Tracés à montrer" value={e.whose} onChange={(x) => e.setWhose(x.target.value as Whose)} title={`${from}Ton choix est gardé pour toutes les actions que Tino a analysées`} className="min-w-0 rounded-lg border border-line bg-bg-card px-1 py-0.5 text-[11.5px] font-medium text-ink">
            {(Object.keys(WHOSE) as Whose[]).map((w) => <option key={w} value={w}>{w}</option>)}
          </select>}
        </div>
        {e?.long && (edited(e.store.zones) || colored(e.store.zones)) && <button type="button" onClick={() => e.resetZones()} className="mb-1 rounded-lg border border-line px-2.5 py-0.5 text-[12px] font-medium text-brand hover:bg-bg-hover">Annuler mes changements</button>}
        {e && <ChartTiles list tiles={e.tiles} valuation={e.long ? valuation : undefined} c={e.c} off={(k) => e.off.has(k)} onToggle={(k) => e.toggleTile(k)} />}
      </div>
    </aside>
  );
}
