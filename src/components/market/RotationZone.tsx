import { Fragment, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Rotation, SectorRow } from '@/sectorRotation';
import { fr } from '@/format';

const pts = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0pt${Math.abs(v) >= 2 ? 's' : ''}`;
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;

/** The sectors of one zone against its market, best first (bars from the middle line); a big sector made of several funds unfolds into them. */
export default function RotationZone({ rot, title, shares, compact = false }: {
  rot: Rotation; title?: string; shares: Map<string, number>; compact?: boolean;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const max = Math.max(1, ...rot.rows.flatMap((r) => [r, ...(r.members ?? [])]).map((r) => Math.abs(r.gap)));
  const line = (r: SectorRow, toggle: (() => void) | undefined, unfolded: boolean, sub = false) => {
    const w = (Math.abs(r.gap) / max) * 50;
    const share = sub ? 0 : shares.get(r.app) ?? 0;
    const name = compact ? r.label.replace(/ \(.*\)$/, '') : r.label;
    const tip = r.members
      ? `${r.label} : moyenne de ${r.members.length} fonds iShares (${r.members.map((m) => m.label.replace(/ \(.*\)$/, '')).join(', ')}), ${pct(r.pct)} contre ${pct(rot.market)} pour le marché. Clique pour voir le détail.`
      : `${r.label} : ${pct(r.pct)} (fonds ${r.ticker}) contre ${pct(rot.market)} pour le marché`;
    return (
      <tr key={r.ticker} className={`border-t border-line first:border-0 ${sub ? 'bg-bg-hover/50' : ''} ${toggle ? 'cursor-pointer hover:bg-bg-hover' : ''}`} onClick={toggle}
        title={`${tip}${share >= 0.5 ? ` · ta part : ${fr(share, 0)}\u00a0%` : ''}`} aria-expanded={toggle ? unfolded : undefined}>
        <td className={`py-2 pr-3 ${sub ? 'pl-6 text-[12.5px] text-ink-muted' : 'font-medium text-ink'} ${compact ? 'max-w-[190px] truncate' : ''}`}>
          {toggle && <ChevronRight size={13} className={`mr-1 inline align-[-2px] text-ink-muted transition-transform ${unfolded ? 'rotate-90' : ''}`} />}
          {name}{r.members && !unfolded && <span className="ml-1 font-normal text-ink-faint">· {r.members.length}</span>}
        </td>
        <td className={`${compact ? 'w-[34%]' : 'w-[38%]'} py-2`}><div className="relative h-2.5" aria-hidden="true">
          <span className="absolute left-1/2 top-[-3px] h-4 w-px bg-ink-faint" />
          <i className={`absolute top-0 rounded-sm ${sub ? 'top-0.5 h-1.5 opacity-70' : 'h-2.5'} ${r.gap >= 0 ? 'bg-gain' : 'bg-accent-red'}`} style={{ left: `${r.gap >= 0 ? 50 : 50 - w}%`, width: `${w}%` }} />
        </div></td>
        <td className={`whitespace-nowrap py-2 pl-3 text-right ${sub ? 'text-[12.5px]' : ''} ${r.gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pts(r.gap)}</td>
        {!compact && <td className="whitespace-nowrap py-2 pl-3 text-right text-ink-muted">{share >= 0.5 ? `${fr(share, 0)}\u00a0%` : sub ? '' : '—'}</td>}
      </tr>
    );
  };
  return (
    <div className="min-w-0">
      {title && <div className="num mb-1 border-b border-line pb-1 text-xs text-ink-muted">{title} {pct(rot.market)}</div>}
      <table className="num w-full text-[13px]">
        {!compact && (
          <thead><tr className="text-left text-xs text-ink-muted">
            <th className="py-1.5 font-normal">Secteur</th><th className="py-1.5 font-normal"><span className="sr-only">Écart</span></th>
            <th className="py-1.5 text-right font-normal" title="Variation du fonds du secteur moins celle du marché, en points de %">Écart avec le marché</th>
            <th className="py-1.5 text-right font-normal" title="Part de tes titres dans ce secteur (fonds répartis selon leur indice)">Ta part</th>
          </tr></thead>
        )}
        <tbody>
          {rot.rows.map((r) => {
            const unfolded = !!r.members && open.includes(r.ticker);
            return (
              <Fragment key={r.ticker}>
                {line(r, r.members ? () => setOpen((o) => (unfolded ? o.filter((x) => x !== r.ticker) : [...o, r.ticker])) : undefined, unfolded)}
                {unfolded && r.members!.map((m) => line(m, undefined, false, true))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
