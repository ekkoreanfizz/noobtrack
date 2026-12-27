import { mockBreadth } from '@/breadth';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { SECTORS } from '@/sectorFunds';
import type { PeriodDef, SectorView } from '@/sectorMoves';
import { signed } from '@/components/sectors/RotationMap';
import { SECTOR_ICON } from '@/components/sectors/sectorIcon';

interface Box { name: string; x: number; y: number; w: number; h: number }
/** Halves the list by weight again and again, always across the longer side. */
function cut(items: [string, number][], x: number, y: number, w: number, h: number): Box[] {
  if (items.length === 1) return [{ name: items[0][0], x, y, w, h }];
  const all = items.reduce((s, [, v]) => s + v, 0);
  let n = 1, sum = items[0][1];
  while (n < items.length - 1 && Math.abs(sum + items[n][1] - all / 2) < Math.abs(sum - all / 2)) sum += items[n++][1];
  const k = sum / all, a = items.slice(0, n), b = items.slice(n);
  return w >= h ? [...cut(a, x, y, w * k, h), ...cut(b, x + w * k, y, w * (1 - k), h)] : [...cut(a, x, y, w, h * k), ...cut(b, x, y + h * k, w, h * (1 - k))];
}

/** The market as a map: the bigger the sector, the bigger its tile (with a floor, so that every name fits); green when it beats the market. */
export default function SectorTiles({ view, period, picked, onPick }: { view: SectorView; period: PeriodDef; picked: string; onPick: (n: string) => void }) {
  const W = 640, H = 500, weights = mockBreadth(view.zone)?.weights ?? {};
  const boxes = cut(Object.entries(weights).map(([n, w]): [string, number] => [n, Math.max(w, 3.4)]).sort((a, b) => b[1] - a[1]), 0, 0, W, H);
  return (
    <section aria-label="La carte des secteurs" className={`${DASH_FRAME} flex flex-col px-4 py-4`}>
      <div className="mb-3 flex items-baseline justify-between px-1">
        <h2 className="text-[15px] font-semibold text-ink">Face au marché</h2>
        <span className="flex items-center gap-3 text-[12.5px] text-ink-muted">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-gain/60" />mieux</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-accent-red/60" />moins bien</span>
        </span>
      </div>
      <div className="num relative min-h-[500px] flex-1">
        {boxes.map((b) => {
          const g = view.lines.find((l) => l.name === b.name)?.gaps[period.id]?.gap ?? 0, Icon = SECTOR_ICON[b.name], small = b.w * b.h < 14000, on = b.name === picked;
          const tone = 0.16 + Math.min(1, Math.abs(g) / 8) * 0.5;
          return (
            <button key={b.name} type="button" aria-pressed={on} onClick={() => onPick(b.name)} className="absolute p-[3px]" style={{ left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, height: `${(b.h / H) * 100}%` }}>
              <span className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-xl text-left text-ink ${small ? 'px-2 py-2.5' : 'p-3.5'} ${on ? 'ring-2 ring-brand' : ''}`} style={{ background: `rgb(var(--${g >= 0 ? 'gain' : 'accent-red'}) / ${tone})` }}>
                <span className={`flex items-start gap-1.5 font-medium leading-tight ${small ? 'text-[12px]' : 'text-[14px]'}`}>{!small && <Icon size={17} strokeWidth={1.8} aria-hidden="true" />}{SECTORS[b.name].short}</span>
                <span className={`font-semibold leading-none ${small ? 'text-[14px]' : b.w * b.h > 60000 ? 'text-[30px]' : 'text-[20px]'}`}>{signed(g)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
