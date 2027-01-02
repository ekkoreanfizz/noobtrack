import { SECTOR_PALETTE } from '@/components/portfolio/SectorRing';
import { eur0 } from '@/format';
import { wholePercents } from '@/format';

export interface Slice { label: string; value: number; color?: string }

const R = 50, TURN = 2 * Math.PI * R, GREY = '#b8ad9c';

export const sliceColor = (s: Slice, i: number) => s.color ?? SECTOR_PALETTE[i % SECTOR_PALETTE.length];
/** Shares in whole percents that add up to 100. */
export const sharesOf = (values: number[]) => wholePercents(values).map((p) => `${p === 0 ? '<\u00a01' : p}\u00a0%`);

/** The biggest slices, and the small ones put together when there are more than `max`. */
export function grouped(items: Slice[], max: number): Slice[] {
  const shown = items.filter((i) => i.value > 0.5).sort((a, b) => b.value - a.value);
  if (shown.length <= max) return shown;
  const rest = shown.slice(max - 1);
  return [...shown.slice(0, max - 1), { label: `Autres (${rest.length})`, value: rest.reduce((s, i) => s + i.value, 0), color: GREY }];
}

/** The ring alone, with a figure in the middle. */
export function Ring({ slices, center, sub, size }: { slices: Slice[]; center: string; sub: string; size: number }) {
  const total = slices.reduce((s, i) => s + i.value, 0);
  let at = 0;
  return (
    <svg width={size} height={size} viewBox="0 0 124 124" className="num shrink-0" role="img" aria-label={slices.map((i) => `${i.label} ${eur0(i.value)}`).join(', ')}>
      {slices.map((s, i) => {
        const part = s.value / total, start = at;
        at += part;
        return <circle key={s.label} cx="62" cy="62" r={R} fill="none" stroke={sliceColor(s, i)} strokeWidth="21" transform="rotate(-90 62 62)"
          strokeDasharray={`${Math.max(0.6, part * TURN - (slices.length > 1 ? 1.5 : 0))} ${TURN}`} strokeDashoffset={-start * TURN} />;
      })}
      <text x="62" y="63" textAnchor="middle" fontSize={center.length > 9 ? 11.5 : 13} fontWeight="600" fill="rgb(var(--ink))">{center}</text>
      <text x="62" y="74" textAnchor="middle" fontSize="8" fill="rgb(var(--ink-muted))">{sub}</text>
    </svg>
  );
}

/** A ring with its legend: name, amount, share. `minus`: what is taken away from the slices (refunds, money missing), written under them. */
export default function PaperRing({ slices, minus = [], center, sub }: { slices: Slice[]; minus?: Slice[]; center: string; sub: string }) {
  const total = slices.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return <p className="mt-3 text-[12px] text-ink-muted">Rien à répartir sur cette période.</p>;
  const shares = sharesOf(slices.map((s) => s.value));
  const row = 'flex items-baseline gap-1.5 border-t border-line py-[4.5px] text-[11.5px] leading-tight first:border-0';
  return (
    <div className="num flex flex-1 items-center gap-3">
      <Ring slices={slices} center={center} sub={sub} size={122} />
      <ul className="min-w-0 flex-1">
        {slices.map((s, i) => (
          <li key={s.label} className={row}>
            <i className="h-2 w-2 shrink-0 self-center rounded-full" style={{ background: sliceColor(s, i) }} />
            <span className="min-w-0 flex-1 break-words">{s.label}</span>
            <span className="shrink-0 whitespace-nowrap text-ink-muted">{eur0(s.value)}</span>
            <span className="w-8 shrink-0 whitespace-nowrap text-right font-medium">{shares[i]}</span>
          </li>
        ))}
        {minus.map((s) => <li key={s.label} className={row}><span className="min-w-0 flex-1 pl-4">{s.label}</span><span className="shrink-0 whitespace-nowrap text-accent-red">−{eur0(Math.abs(s.value))}</span><span className="w-8 shrink-0" /></li>)}
      </ul>
    </div>
  );
}
