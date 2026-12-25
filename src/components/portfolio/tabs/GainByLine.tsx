import { useState } from 'react';
import type { ComputedPosition } from '@/positions';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { eur0, fr } from '@/format';

const MAX = 4;

/** Which lines make the gain and which ones cost: two columns, the biggest amounts first, all the bars on one scale. */
export default function GainByLine({ lines, onOpen }: { lines: ComputedPosition[]; onOpen: (p: ComputedPosition) => void }) {
  const [all, setAll] = useState(false);
  const up = lines.filter((p) => p.pnl > 0.5).sort((a, b) => b.pnl - a.pnl), down = lines.filter((p) => p.pnl < -0.5).sort((a, b) => a.pnl - b.pnl);
  const top = Math.max(1, ...lines.map((p) => Math.abs(p.pnl)));
  if (!up.length && !down.length) return null;
  const column = (title: string, list: ComputedPosition[], gain: boolean) => (
    <div>
      <div className="mb-1 text-[13px] text-ink-muted">{title}</div>
      {list.length ? (
        <ul className="num">
          {(all ? list : list.slice(0, MAX)).map((p) => (
            <li key={`${p.envelopeId}|${p.ticker}`}>
              <button type="button" onClick={() => onOpen(p)} title={`Ouvrir la fiche de ${p.name}`} className="-mx-1.5 block w-[calc(100%+12px)] rounded-lg px-1.5 py-1.5 text-left hover:bg-bg-hover">
                <span className="flex items-center justify-between gap-3 text-[13.5px]">
                  <span className="min-w-0 truncate text-ink">{p.name}</span>
                  <span className="shrink-0 whitespace-nowrap"><b className={`font-semibold ${gain ? 'text-gain' : 'text-accent-red'}`}>{gain ? '+' : '−'}{eur0(Math.abs(p.pnl))}</b>{p.cost > 0 && <span className="ml-2 inline-block w-[58px] text-right text-[12.5px] text-ink-muted">{gain ? '+' : '−'}{fr(Math.abs((p.pnl / p.cost) * 100), 1)}{'\u00a0'}%</span>}</span>
                </span>
                <span className="mt-1 block h-[7px] overflow-hidden rounded-full bg-line-soft"><span className={`block h-full rounded-full ${gain ? 'bg-gain/75' : 'bg-accent-red/75'}`} style={{ width: `${(Math.abs(p.pnl) / top) * 100}%` }} /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="py-1.5 text-[13.5px] text-ink">{gain ? 'Aucune ligne en gain.' : 'Aucune ligne en perte.'}</p>}
    </div>
  );
  return (
    <DashCard label="Ce qui fait ton gain">
      <DashTitle title="Ce qui fait ton gain" right={up.length > MAX || down.length > MAX ? <button type="button" onClick={() => setAll(!all)} className="text-[13px] font-semibold text-brand hover:underline">{all ? 'Réduire' : `Tout voir (${up.length + down.length}) ›`}</button> : undefined} />
      <div className="mt-3 grid gap-x-10 gap-y-4 md:grid-cols-2">{column('En gain', up, true)}{column('En perte', down, false)}</div>
    </DashCard>
  );
}
