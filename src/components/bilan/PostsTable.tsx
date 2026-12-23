import type { Bilan } from '@/bilan';
import { eur0 } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

/** « Où est ton patrimoine »: each post at the start and at the end of the period. */
export default function PostsTable({ posts, from, to }: { posts: Bilan['posts']; from: string; to: string }) {
  const total = posts.reduce((s, p) => ({ start: s.start + p.start, end: s.end + p.end }), { start: 0, end: 0 });
  const cell = 'py-2 pl-3 text-right';
  return (
    <section className={`${DASH_FRAME} px-5 py-4`} aria-label="Où est ton patrimoine">
      <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Où est ton patrimoine</h2>
      <table className="num mt-1 w-full text-[13.5px]">
        <thead><tr className="text-xs text-ink-muted"><th className="py-1.5 text-left font-normal">Poste</th><th className="py-1.5 pl-3 text-right font-normal">{from}</th><th className="py-1.5 pl-3 text-right font-normal">{to}</th><th className="py-1.5 pl-3 text-right font-normal">Écart</th></tr></thead>
        <tbody>
          {posts.map((p) => (
            <tr key={p.key} className="border-t border-line"><td className="py-2 text-ink">{p.label}</td><td className={`${cell} text-ink-muted`}>{eur0(p.start)}</td><td className={`${cell} text-ink`}>{eur0(p.end)}</td><td className={`${cell} font-semibold text-ink`}>{signed(p.end - p.start)}</td></tr>
          ))}
          <tr className="border-t-[1.5px] border-line-strong font-semibold text-ink"><td className="py-2">Total</td><td className={cell}>{eur0(total.start)}</td><td className={cell}>{eur0(total.end)}</td><td className={cell}>{signed(total.end - total.start)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}
