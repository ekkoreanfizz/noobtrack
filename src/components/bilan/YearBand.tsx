import AmountCurve from '@/components/AmountCurve';
import { eur0, isoLocal } from '@/format';
import { usePrinting } from '@/usePrinting';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;

/** Band of « Mon année »: net worth at the end, its change, two figures and the curve of the year. */
export default function YearBand({ endLabel, end, change, since, tiles, curve, empty }: {
  endLabel: string; end: number | null; change: number | null; since: string;
  tiles: { label: string; value: string; sub: string; tip: string }[]; curve: { date: string; value: number }[]; empty?: string;
}) {
  const printing = usePrinting();
  const chart = (print?: { width: number; height: number }) => <AmountCurve rows={curve} today={isoLocal()} name={() => 'Patrimoine net'} print={print} />;
  return (
    <section aria-label="Ton année en bref" className="bilan-band page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{endLabel}</div>
        <div className="font-display num mt-0.5 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{end !== null ? eur0(end) : '—'}</div>
        {change !== null && <div className={`num mt-1 text-[14px] font-semibold ${change >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc4b8]'}`} title="Tout compte : ce que tu as mis de côté, les marchés, le crédit remboursé…">{signed(change)} {since}</div>}
        <div className="num band-foot mt-5 grid grid-cols-2 gap-2.5">
          {tiles.map((t) => (
            <div key={t.label} title={t.tip} className="rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-3">
              <div className="text-[13px] text-[#e9dccd]">{t.label}</div>
              <div className="mt-0.5 text-[20px] font-semibold">{t.value}</div>
              <div className="mt-0.5 text-[12.5px] text-[#e9dccd]">{t.sub}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-end">
        {empty || curve.length < 2 ? <p className="my-auto max-w-md text-[13.5px] text-[#f1e6da]">{empty ?? 'La courbe apparaîtra dès le deuxième jour noté.'}</p>
          : printing ? <div className="shrink-0" style={{ height: 190 }}>{chart({ width: 620, height: 190 })}</div>
            : <div className="min-h-[210px] flex-1">{chart()}</div>}
      </div>
    </section>
  );
}
