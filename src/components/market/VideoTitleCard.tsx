import type { Candle } from '@/priceStats';
import { TIE_FRAME, TieStrip } from '@/components/resources/Tie';
import type { Tie } from '@/useMine';
import type { StudiedTitle } from '@/useVideoTitles';

const W = 220, H = 54;

/** One year of closes, one point per week: the shape, not the figures. */
function Spark({ pts }: { pts: Candle[] }) {
  const year = pts.slice(-252);
  const c = year.filter((_, i) => i % 5 === (year.length - 1) % 5).map((p) => p.close);
  if (c.length < 2) return null;
  const lo = Math.min(...c), hi = Math.max(...c);
  const y = (v: number) => (hi === lo ? H / 2 : H - 4 - ((v - lo) / (hi - lo)) * (H - 8));
  const d = c.map((v, i) => `${i ? 'L' : 'M'}${((i / (c.length - 1)) * W).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const up = c[c.length - 1] >= c[0];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`h-[54px] w-full ${up ? 'text-gain' : 'text-accent-red'}`} aria-hidden="true">
      <path d={`${d}L${W} ${H}L0 ${H}Z`} fill="currentColor" opacity="0.1" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** A title talked about: its name, the shape of its year, where it is talked about. A held or followed title has its own colour and says so at the top. */
export default function VideoTitleCard({ t, where, reading, seen, tie, onOpen }: { t: StudiedTitle; /** « ▶ Ven. 12:05 », « Article »… */ where: string[]; reading: boolean; seen: boolean; tie: Tie; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} title={`${t.name} : voir ce qui en est dit, à côté de son graphique`}
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border-[1.5px] bg-bg-card text-left shadow-[0_2px_0_rgb(var(--line))] transition hover:-translate-y-px hover:shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.1)] ${tie ? TIE_FRAME[tie] : 'border-line hover:border-line-strong/70'}`}>
      {tie && <TieStrip tie={tie} />}
      <span className="block w-full px-3.5 pb-2.5 pt-2.5">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[14px] font-semibold text-ink">{t.name}</span>
          {seen && <span className="shrink-0 text-[12px] font-semibold text-gain">✓ vu</span>}
        </span>
        <span className="mt-1.5 block h-[54px]">{t.pts ? <Spark pts={t.pts} /> : <span className="grid h-full place-items-center rounded-lg bg-bg-hover/60 text-[12px] text-ink-muted">{t.symbol && reading ? 'Lecture du cours…' : 'Cours non trouvé'}</span>}</span>
        <span className="num mt-1.5 flex flex-wrap gap-x-2.5 text-[12px] font-semibold text-brand">{where.map((w) => <span key={w}>{w}</span>)}</span>
      </span>
    </button>
  );
}
