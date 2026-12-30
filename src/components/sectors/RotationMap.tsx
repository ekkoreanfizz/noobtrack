import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { fr } from '@/format';
import { SECTORS } from '@/sectorFunds';
import { useWidth } from '@/useWidth';
import type { PeriodDef, SectorView } from '@/sectorMoves';

const L = 36, R = 14, T = 26, B = 34;
type Box = [number, number, number, number];
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** Places tried for a name around its point: right, left, above, below, the corners, then a line further. */
const SPOTS: [number, number, 'start' | 'end' | 'middle'][] = [[10, 4, 'start'], [-10, 4, 'end'], [0, -11, 'middle'], [0, 20, 'middle'], [10, 16, 'start'], [-10, 16, 'end'], [10, -8, 'start'], [-10, -8, 'end'],
  [0, -25, 'middle'], [0, 34, 'middle'], [10, 30, 'start'], [-10, 30, 'end'], [10, -22, 'start'], [-10, -22, 'end']];
export const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}`;
const up5 = (v: number) => Math.max(5, Math.ceil(v / 5) * 5);

/** The four corners: up = ahead of the market now, right = ahead over the period before. */
export default function RotationMap({ view, period, picked, onPick }: { view: SectorView; period: PeriodDef; picked: string; onPick: (n: string) => void }) {
  const [frame, W] = useWidth(1000), H = Math.round(Math.max(380, Math.min(470, W * 0.47)));
  const pts = view.lines.flatMap((l) => { const g = l.gaps[period.id]; return g ? [{ name: l.name, short: SECTORS[l.name].short, ...g }] : []; }).sort((a, b) => b.gap - a.gap);
  const mx = up5(Math.max(...pts.map((p) => Math.abs(p.before))) * 1.3), my = up5(Math.max(...pts.map((p) => Math.abs(p.gap))) * 1.15);
  const hx = mx >= 20 ? 10 : 5, hy = my >= 15 ? 10 : my >= 10 ? 5 : 3;
  const X = (v: number) => L + ((v + mx) / (2 * mx)) * (W - L - R), Y = (v: number) => T + ((my - v) / (2 * my)) * (H - T - B);
  const taken: Box[] = [[L, T, L + 112, T + 24], [W - R - 130, T, W - R, T + 24], [L, H - B - 26, L + 140, H - B], [W - R - 118, H - B - 26, W - R, H - B]];
  const dot = (p: { before: number; gap: number }): Box => [X(p.before) - 7, Y(p.gap) - 7, X(p.before) + 7, Y(p.gap) + 7];
  const placed = pts.map((p) => {
    const x = X(p.before), y = Y(p.gap), w = p.short.length * 6.9;
    const box = ([dx, dy, a]: (typeof SPOTS)[number]): Box => { const x0 = a === 'start' ? x + dx : a === 'end' ? x + dx - w : x - w / 2; return [x0, y + dy - 11, x0 + w, y + dy + 3]; };
    const others = pts.filter((q) => q !== p).map(dot);
    const spot = SPOTS.find((s) => { const b = box(s); return b[0] > L + 2 && b[2] < W - R && ![...taken, ...others].some((o) => hit(b, o)); }) ?? SPOTS[0];
    taken.push(box(spot));
    return { ...p, x, y, spot };
  });
  const corner = 'fill-ink text-[13.5px] font-medium', axis = 'fill-ink-muted text-[11.5px]';
  return (
    <section aria-label="La carte des rotations" className={`${DASH_FRAME} px-6 py-4`}>
      <h2 className="text-[15px] font-semibold text-ink">La carte des rotations</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">En haut : devant le marché {period.now}. À droite : devant {period.before}.</p>
      <div ref={frame}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="num block" role="img" aria-label="Chaque secteur placé selon son écart avec le marché, sur la période et sur celle d’avant">
        <rect x={L} y={T} width={X(0) - L} height={Y(0) - T} className="fill-gain" opacity=".09" />
        <rect x={X(0)} y={Y(0)} width={W - R - X(0)} height={H - B - Y(0)} className="fill-accent-red" opacity=".08" />
        <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} className="stroke-ink-faint" opacity=".6" />
        <line x1={X(0)} x2={X(0)} y1={T} y2={H - B} className="stroke-line-strong" />
        <text x={L + 8} y={T + 18} className={corner}>↗ Ils repartent</text>
        <text x={W - R - 8} y={T + 18} textAnchor="end" className={corner}>↑ Toujours devant</text>
        <text x={L + 8} y={H - B - 10} className={corner}>↓ Toujours derrière</text>
        <text x={W - R - 8} y={H - B - 10} textAnchor="end" className={corner}>↘ Ils décrochent</text>
        {[-hx, hx].map((v) => <text key={v} x={X(v)} y={H - B + 16} textAnchor="middle" className={axis}>{signed(v, 0)}</text>)}
        {[-hy, hy].map((v) => <text key={v} x={L - 6} y={Y(v) + 4} textAnchor="end" className={axis}>{signed(v, 0)}</text>)}
        <text x={X(0)} y={H - B + 31} textAnchor="middle" className={axis}>{period.before}</text>
        {placed.map((p) => (
          <g key={p.name} className="cursor-pointer" onClick={() => onPick(p.name)}>
            <title>{`${p.short}\u00a0: ${signed(p.gap)} pts ${period.now}, ${signed(p.before)} pts ${period.before}`}</title>
            <circle cx={p.x} cy={p.y} r={p.name === picked ? 8 : 6} strokeWidth="2" className={`stroke-brand ${p.move === 'stable' ? 'fill-bg-card' : 'fill-brand'}`} />
            <text x={p.x + p.spot[0]} y={p.y + p.spot[1]} textAnchor={p.spot[2]} className={`fill-ink text-[12.5px] ${p.name === picked ? 'font-medium' : 'font-medium'}`}>{p.short}</text>
          </g>
        ))}
      </svg>
      </div>
      <p className="mt-2 text-[11.5px] text-ink-faint">● mouvement net · ○ pas encore net : écart trop petit, ou ça s’inverse si on décale la période de quelques jours</p>
    </section>
  );
}
