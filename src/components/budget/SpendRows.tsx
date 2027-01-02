import { eur, eur0 } from '@/format';
import { REFUND, UNSORTED } from '@/statementImport';

export type SpendLine = { c: string; /** Planned. */ p: number; /** Spent. */ r: number };

const GRID = 'num grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-2 text-[13px]';

/** Spending of a month by category, in two columns read one after the other. */
export default function SpendRows({ lines, onHover }: { lines: SpendLine[]; onHover: (c: string, e: React.MouseEvent<HTMLElement>) => void }) {
  const most = Math.max(1, ...lines.map((x) => x.r)), half = Math.ceil(lines.length / 2);
  const over = (x: SpendLine) => x.p > 0 && x.r > x.p + 1;
  const row = (x: SpendLine) => (
    <div key={x.c} onMouseMove={(e) => onHover(x.c, e)} className={GRID}>
      <span className={`truncate ${x.c === UNSORTED ? 'text-accent-amber' : 'text-ink'}`}>{x.c}</span>
      <span className="h-2 overflow-hidden rounded bg-line-soft">
        {over(x) ? <span className="flex h-full gap-[3px]"><i className="rounded-l bg-accent-red/35" style={{ width: `${(x.p / x.r) * 100}%` }} /><i className="flex-1 rounded-r bg-accent-red" /></span>
          : <span className="block h-full rounded bg-cash" style={{ width: `${Math.max(0, Math.min(100, (x.r / (x.p > 0 ? x.p : most)) * 100))}%` }} />}
      </span>
      <span className="flex items-baseline justify-end gap-3 text-ink">
        <span className="min-w-[72px] text-right">{over(x) && <b className="mr-3 font-medium text-accent-red">+{eur0(x.r - x.p)}</b>}{x.c === REFUND ? <span className="text-gain" title="Déduit de tes dépenses du mois">{eur(-x.r)} reçus</span> : eur(x.r)}</span>
        <span className="w-[112px] text-right text-ink-muted">{x.p > 0 ? `sur ${eur0(x.p)} prévus` : x.c === REFUND || x.c === UNSORTED ? '' : 'non prévu'}</span>
      </span>
    </div>
  );
  return (
    <div role="group" aria-label="Dépenses par catégorie" className="mt-3 grid gap-x-12 lg:grid-cols-2">
      <div>{lines.slice(0, half).map(row)}</div>
      <div>{lines.slice(half).map(row)}</div>
    </div>
  );
}
