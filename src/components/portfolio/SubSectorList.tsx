import type { SubSector } from '@/industries';
import type { Row } from '@/components/portfolio/SectorRing';
import { eur0, fr } from '@/format';

/** Sectors with the sub-sectors of the shares and their names; the sectors held only through funds follow on one line each, smaller. */
export default function SubSectorList({ rows, sum, inside, onHover }: { rows: Row[]; sum: number; inside: Map<string, SubSector[]>; onHover: (i: number | null) => void }) {
  const pct = (v: number) => `${fr((v / sum) * 100, 1)}\u00a0%`;
  const all = rows.map((r, i) => ({ ...r, i, subs: inside.get(r.label) ?? [] }));
  const mine = all.filter((r) => r.subs.length), others = all.filter((r) => !r.subs.length);
  return (
    <div className="num min-w-0 text-[13.5px]" onMouseLeave={() => onHover(null)}>
      <ul className="list-columns">
        {mine.map((r) => {
          const own = r.subs.reduce((s, x) => s + x.value, 0), funds = r.value - own;
          return (
            <li key={r.label} onMouseEnter={() => onHover(r.i)} className="mb-4 break-inside-avoid">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 font-semibold text-ink"><Dot color={r.color} /><span className="truncate">{r.label}</span></span>
                <b className="shrink-0 font-semibold text-ink">{pct(r.value)}</b>
              </div>
              <span className="my-1.5 flex h-1.5 overflow-hidden rounded-full bg-line-soft" title={`Par tes actions : ${eur0(own)}${funds > 0.5 ? ` · par tes ETF : ${eur0(funds)}` : ''}`}>
                <i style={{ width: `${(own / sum) * 100}%`, background: r.color }} /><i style={{ width: `${(funds / sum) * 100}%`, background: r.color, opacity: 0.35 }} />
              </span>
              {r.subs.map((x) => (
                <div key={x.label} title={`${x.names.join(', ')} : ${eur0(x.value)}`} className="flex items-baseline justify-between gap-3 py-0.5 text-[13px]">
                  <span className="min-w-0 leading-snug text-ink">{x.label} <span className="whitespace-nowrap text-[12px] text-ink-muted">{x.names.slice(0, 2).join(', ')}{x.names.length > 2 ? ` +${x.names.length - 2}` : ''}</span></span>
                  <span className="shrink-0 text-ink">{pct(x.value)}</span>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && (
        <div className="border-t-[1.5px] border-line-soft pt-2.5 text-[12.5px] text-ink-muted">
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {others.map((r) => <span key={r.label} onMouseEnter={() => onHover(r.i)} title={eur0(r.value)} className="inline-flex items-center gap-1.5 whitespace-nowrap"><Dot color={r.color} />{r.label} <b className="font-semibold text-ink">{pct(r.value)}</b></span>)}
          </span>
        </div>
      )}
      <p className="mt-2 text-[12px] text-ink-muted">En plus clair : la part de tes ETF, qui ne publient que leurs grands secteurs.</p>
    </div>
  );
}

const Dot = ({ color }: { color: string }) => <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
