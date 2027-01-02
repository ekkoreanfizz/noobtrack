import type { Bilan } from '@/bilan';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { dayFr } from '@/chartDates';
import { eur0 } from '@/format';

/** Charts of the Bilan's sheets of paper, drawn at a fixed size (a responsive chart keeps the width of the screen). */
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const W = 690, STEP = W / 12, MUTED = 'rgb(var(--ink-muted))', INK = 'rgb(var(--ink))', LINE = 'rgb(var(--line-strong))';

/** On the band: net worth day after day, its lowest and highest amounts on the side. */
export function WorthCurve({ days, from, to }: { days: NetWorthSnapshot[]; from: string; to: string }) {
  const before = days.filter((d) => d.date < from).at(-1), inside = days.filter((d) => d.date >= from && d.date <= to);
  const pts = before ? [before, ...inside] : inside;
  if (pts.length < 3) return null;
  const w = 380, h = 128, x0 = 62, t = (d: string) => new Date(`${d}T12:00:00Z`).getTime(), a = t(pts[0].date), z = t(pts.at(-1)!.date);
  const low = Math.min(...pts.map((p) => p.total)), high = Math.max(...pts.map((p) => p.total)), span = Math.max(1, high - low);
  const at = pts.map((p) => [x0 + ((t(p.date) - a) / (z - a)) * (w - x0 - 6), 10 + (1 - (p.total - low) / span) * (h - 34)] as const);
  const line = at.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="num shrink-0 self-center" role="img" aria-label="Patrimoine net jour après jour" fontSize="10" fill="rgb(255 255 255 / 0.8)">
      {(high - low > 1 ? [high, low] : [high]).map((v) => { const y = 10 + (1 - (v - low) / span) * (h - 34); return <g key={v}><line x1={x0} x2={w} y1={y} y2={y} stroke="rgb(255 255 255 / 0.2)" strokeDasharray="2 3" /><text x={x0 - 6} y={y + 3.5} textAnchor="end">{eur0(v)}</text></g>; })}
      <path d={`${line}L${at.at(-1)![0]} ${h - 20}L${x0} ${h - 20}Z`} fill="rgb(255 255 255 / 0.12)" />
      <path d={line} fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={at.at(-1)![0]} cy={at.at(-1)![1]} r="3.5" fill="#fff" />
      <text x={x0} y={h - 5}>{dayFr(pts[0].date)}</text><text x={w} y={h - 5} textAnchor="end">{dayFr(pts.at(-1)!.date)}</text>
    </svg>
  );
}

/** Net worth change of each month: bars above and under a line, with the amount on each. */
export function MonthBars({ months }: { months: NonNullable<Bilan['months']> }) {
  const H = 150, all = months.map((m) => m.change ?? 0), top = Math.max(0, ...all), low = Math.min(0, ...all);
  const scale = (H - 30) / Math.max(1, top - low), zero = 15 + top * scale;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H + 18}`} className="num block" role="img" aria-label="Évolution du patrimoine mois par mois">
      <line x1="0" x2={W} y1={zero} y2={zero} stroke={LINE} />
      {months.map(({ ym, change: v }, i) => {
        const x = STEP * i + STEP / 2, h = Math.abs(v ?? 0) * scale;
        return (
          <g key={ym} fontSize="10" textAnchor="middle">
            {v !== null && <rect x={x - 17} width="34" y={v >= 0 ? zero - h : zero} height={Math.max(1, h)} rx="3" fill={v >= 0 ? 'rgb(var(--gain))' : 'rgb(var(--accent-red))'} />}
            <text x={x} y={v === null || v >= 0 ? zero - h - 4 : zero + h + 11} fill={v === null ? MUTED : INK}>{v === null ? '—' : signed(v)}</text>
            <text x={x} y={H + 14} fill={MUTED}>{SHORT[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Income and expenses of each month, side by side. */
export function BudgetBars({ months }: { months: { m: number; income: number; spent: number }[] }) {
  const H = 112, top = Math.max(1, ...months.flatMap((m) => [m.income, m.spent])), y = (v: number) => (Math.max(0, v) / top) * (H - 6);
  return (
    <>
      <div className="mb-1 flex gap-4 text-[10.5px] text-ink-muted">{[['#9aa86f', 'Revenus'], ['#c0703f', 'Dépenses']].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}</div>
      <svg width="100%" viewBox={`0 0 ${W} ${H + 16}`} className="num block" role="img" aria-label="Revenus et dépenses mois par mois">
        {months.map(({ m, income, spent }) => {
          const x = STEP * m + STEP / 2;
          return <g key={m}><rect x={x - 17} width="16" y={H - y(income)} height={y(income)} rx="2" fill="#9aa86f" /><rect x={x + 1} width="16" y={H - y(spent)} height={y(spent)} rx="2" fill="#c0703f" /><text x={x} y={H + 13} fontSize="10" textAnchor="middle" fill={MUTED}>{SHORT[m]}</text></g>;
        })}
        <line x1="0" x2={W} y1={H} y2={H} stroke={LINE} />
      </svg>
    </>
  );
}
