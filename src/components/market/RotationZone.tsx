import type { Rotation } from '@/sectorRotation';
import { fr } from '@/format';

const pts = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0pt${Math.abs(v) >= 2 ? 's' : ''}`;
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;

/** The sectors of one zone against its market, best first (bars from the middle line). */
export default function RotationZone({ rot, title, shares, compact = false }: {
  rot: Rotation; title?: string; shares: Map<string, number>; compact?: boolean;
}) {
  const max = Math.max(1, ...rot.rows.map((r) => Math.abs(r.gap)));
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
            const w = (Math.abs(r.gap) / max) * 50;
            const share = shares.get(r.app) ?? 0;
            return (
              <tr key={r.ticker} className="border-t border-line first:border-0" title={`${r.label} : ${pct(r.pct)} (fonds ${r.ticker}) contre ${pct(rot.market)} pour le marché${share >= 0.5 ? ` · ta part : ${fr(share, 0)}\u00a0%` : ''}`}>
                <td className={`py-2 pr-3 font-medium text-ink ${compact ? 'max-w-[150px] truncate' : ''}`}>{compact ? r.label.replace(/ \(.*\)$/, '') : r.label}</td>
                <td className={`${compact ? 'w-[34%]' : 'w-[38%]'} py-2`}><div className="relative h-2.5" aria-hidden="true">
                  <span className="absolute left-1/2 top-[-3px] h-4 w-px bg-ink-faint" />
                  <i className={`absolute top-0 h-2.5 rounded-sm ${r.gap >= 0 ? 'bg-gain' : 'bg-accent-red'}`} style={{ left: `${r.gap >= 0 ? 50 : 50 - w}%`, width: `${w}%` }} />
                </div></td>
                <td className={`whitespace-nowrap py-2 pl-3 text-right ${r.gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pts(r.gap)}</td>
                {!compact && <td className="whitespace-nowrap py-2 pl-3 text-right text-ink-muted">{share >= 0.5 ? `${fr(share, 0)}\u00a0%` : '—'}{r.app !== r.label.replace(/ \(.*\)$/, '') && share >= 0.5 ? <span className="text-ink-faint"> ({r.app.toLowerCase()})</span> : null}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
