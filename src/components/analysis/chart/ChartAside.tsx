import { F } from '@/forme';
import { useState, type ReactNode } from 'react';
import type { Verdict } from '@/glance';
import type { TitleData } from '@/titleChart/data';
import type { TitleEngine } from '@/titleChart/engine';
import type { Whose } from '@/titleChart/compare';
import type { Valuation } from '@/useValuation';
import { edited } from '@/titleChart/reading';
import { day, nf, pc } from '@/titleChart/text';
import { DOT } from '@/components/analysis/SheetTabs';
import ChartTiles from '@/components/analysis/chart/ChartTiles';

export const WHOSE: Record<Whose, string> = { Tino: 'Tracés de Tino', Appli: 'Tracés de l’appli', 'Les deux': 'Comparer les deux' };

/** On the right of the chart in a sheet: the price, then what holds it and what stops it, one line each, then `children`. */
export default function ChartAside({ data, e, seen, unit, ccyNote, valuation, verdict, children }: { data: TitleData; e: TitleEngine | null; seen: TitleData['video'] | TitleData['band']; unit: string; ccyNote: string; valuation?: Valuation; verdict?: Verdict; children: ReactNode }) {
  const f = F(), [tab, setTab] = useState(0);
  const from = seen && (seen.video ? <a className="underline underline-offset-2 hover:text-ink" target="_blank" rel="noreferrer" href={`https://www.youtube.com/watch?v=${seen.video}${seen.at ? `&t=${seen.at}s` : ''}`}>vidéo du {day(seen.date)}</a> : `vidéo de ${day(seen.date, { month: 'long', year: 'numeric' })}`);
  const tabs = ['Zones', 'Repères', 'RSI', 'Concurrents'], kids = Array.isArray(children) ? children : [];
  if (f === 'B' || f === 'D' || f === 'E' || f === 'F' || f === 'G') return null;
  return (
    <aside className="order-2 flex shrink-0 flex-col gap-2.5 pt-0.5" style={{ width: f === 'C' ? 400 : 270 }}>
      <div className="num">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="flex items-baseline gap-2.5"><b className="text-[24px] font-semibold leading-tight text-ink">{nf(data.last[4])}{unit}</b>
            {e?.perf && <strong className={`text-[15px] font-semibold ${e.perf.pct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pc(e.perf.pct)}</strong>}</span>
          {verdict && <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-ink" title={verdict.why}><i aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[verdict.tone]}`} />{verdict.word}</span>}
        </div>
        <div className="text-[12px] leading-snug text-ink-muted">{ccyNote.trim()} {e?.perf?.words}</div>
      </div>
      {f === 'C' && <div className="grid grid-cols-4 gap-1 rounded-xl bg-bg-hover p-1">{tabs.map((t, i) => <button key={t} type="button" data-onglet={i} onClick={() => setTab(i)} className={`rounded-lg py-1.5 text-[12.5px] font-semibold ${tab === i ? 'bg-brand text-white' : 'text-ink-muted'}`}>{t}</button>)}</div>}
      {f === 'C' && tab > 0 && kids[tab - 1]}
      <div hidden={f === 'C' && tab > 0} className={f === 'C' ? '' : 'border-t border-line pt-2.5'}>
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 text-[12px] text-ink-muted">
          <h3 className="text-[12.5px] font-semibold text-ink">Soutiens et plafonds</h3>
          {e?.long && (seen ? <>
            <select aria-label="Tracés à montrer" value={e.whose} onChange={(x) => e.setWhose(x.target.value as Whose)} title="Ton choix est gardé pour toutes les actions que Tino a analysées" className="rounded-lg border border-line bg-bg-card px-1 py-0.5 text-[11.5px] font-semibold text-ink">
              {(Object.keys(WHOSE) as Whose[]).map((w) => <option key={w} value={w}>{WHOSE[w]}</option>)}
            </select>
            <span className="w-full">Vue par Tino, {from}</span>
          </> : <span>calculés par l’appli</span>)}
        </div>
        {e?.long && edited(e.store.zones) && <button type="button" onClick={() => e.resetZones()} className="mb-1 rounded-lg border border-line px-2.5 py-0.5 text-[12px] font-semibold text-brand hover:bg-bg-hover">Annuler mes changements</button>}
        {e && <ChartTiles list tiles={e.tiles} valuation={e.long ? valuation : undefined} c={e.c} off={(k) => e.off.has(k)} onToggle={(k) => e.toggleTile(k)} />}
      </div>
      {f !== 'C' && children}
    </aside>
  );
}
