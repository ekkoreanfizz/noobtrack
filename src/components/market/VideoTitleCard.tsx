import type { Candle } from '@/priceStats';
import type { StudiedTitle } from '@/useVideoTitles';
import { fr } from '@/format';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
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

/** A title studied in the Friday video: its name, its week, the shape of its year, the minute. */
export default function VideoTitleCard({ t, reading, onOpen }: { t: StudiedTitle; reading: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} title={`${t.name} : ouvrir la vidéo à ${t.time}, à côté de son graphique`}
      className="block min-w-0 rounded-2xl border-[1.5px] border-line bg-bg-card px-3.5 pb-2.5 pt-3 text-left shadow-[0_2px_0_rgb(var(--line))] transition hover:border-line-strong/70 hover:shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.08)]">
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-[14px] font-semibold text-ink">{t.name}</span>
        {t.week !== null && <span className={`num shrink-0 text-[12.5px] font-semibold ${t.week >= 0 ? 'text-gain' : 'text-accent-red'}`} title="Depuis lundi (contre la clôture du vendredi d’avant)">{pct(t.week)}</span>}
      </span>
      <span className="mt-1.5 block h-[54px]">{t.pts ? <Spark pts={t.pts} /> : <span className="grid h-full place-items-center rounded-lg bg-bg-hover/60 text-[12px] text-ink-muted">{t.symbol && reading ? 'Lecture du cours…' : 'Cours non trouvé'}</span>}</span>
      <span className="mt-2 flex items-center justify-between gap-2 text-[12px]">
        <span className="num font-semibold text-brand">▶ {t.time}</span>
        {t.mine && <span className="rounded-full bg-warn-bg px-2 py-px font-medium text-accent-amber">dans tes lignes</span>}
      </span>
    </button>
  );
}
