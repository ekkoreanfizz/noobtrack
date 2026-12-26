import type { RealEstateAsset } from '@/types';
import Amount from '@/components/Amount';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import House from '@/components/realestate/House';
import { ownedShare } from '@/components/realestate/figures';
import { currentRemaining } from '@/realEstate';
import { eur0 } from '@/format';

/** One property in the row of properties: its drawing, its value and what is still owed on it. A click opens its detail. */
export default function AssetTile({ a, today, open, onOpen }: { a: RealEstateAsset; today: Date; open: boolean; onOpen: () => void }) {
  const due = currentRemaining(a, today), share = ownedShare(a, today), pct = Math.round(share * 100);
  return (
    <button type="button" data-glide={a.id} aria-expanded={open} aria-label={a.name} onClick={onOpen}
      className={`${DASH_FRAME} grid w-full content-start gap-3 p-[18px] text-left transition-[translate,border-color] duration-200 hover:-translate-y-1 ${open ? '!border-brand' : ''}`}>
      <House kind={a.kind} share={share} label={`${pct}\u00a0% à toi`} className="h-[132px] w-full rounded-xl bg-bg-hover/50" />
      <span className="min-w-0"><span className="block truncate text-lg font-semibold text-ink" title={a.name}>{a.name}</span><span className="text-[13.5px] text-ink-muted">{a.kind}</span></span>
      <span className="font-display num text-[26px] font-semibold leading-tight text-ink"><Amount value={a.estimatedValue} /></span>
      <span className="num text-[13.5px] text-ink-muted">{due > 0 ? `${pct}\u00a0% à toi, ${eur0(due)} à rembourser` : 'Entièrement à toi'}</span>
    </button>
  );
}
