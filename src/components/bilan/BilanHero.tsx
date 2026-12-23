import type { ReactNode } from 'react';
import type { BilanPart } from '@/bilan';
import { eur0 } from '@/format';

const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';

type Tile = { label: string; value: string; sub: string; tip: string; before?: string | null };

/** Band of the Bilan page: net worth at the end of the period, its change, the three figures behind it, and where the change comes from. */
export default function BilanHero({ nav, endNet, change, period, tiles, parts, empty }: {
  /** Period title with its arrows and the year choice. */
  nav: ReactNode; endNet: number | null; change: number | null; period: string; tiles: Tile[]; parts: BilanPart[];
  /** Shown instead of the figures when there is no history yet. */
  empty?: string;
}) {
  const max = Math.max(1, ...parts.map((p) => Math.abs(p.value)));
  const rows = parts.filter((p) => Math.abs(p.value) > 0.5).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return (
    <section aria-label="Bilan" className="bilan-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="min-w-0">
        {nav}
        <div className="mt-3 text-[13px] text-[#e9dccd]">Patrimoine net en fin de période</div>
        <div className="font-display num mt-0.5 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{endNet !== null ? eur0(endNet) : '—'}</div>
        {change !== null && (
          <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
            <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${change >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc4b8]'}`}>{signed(change)} {period}</span>
          </div>
        )}
        <div className="num mt-5 grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className={box} title={t.tip}>
              <div className="text-xs text-[#e9dccd]">{t.label}</div>
              <div className="mt-0.5 text-[17px] font-semibold">{t.value}</div>
              <div className="text-[11.5px] leading-snug text-[#e9dccd]">{t.sub}</div>
              {t.before && <div className="mt-0.5 text-[11px] text-[#d9c6b2]" title="Le même chiffre pour le mois d’avant, pour comparer">{t.before}</div>}
            </div>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">D’où vient l’écart {period.replace('sur ', 'de ').replace('de le', 'du')}</div>
        {empty ? (
          <p className="mt-4 max-w-md text-[13.5px] text-[#f1e6da]">{empty}</p>
        ) : (
          <div className="num mt-3 flex flex-col gap-2.5">
            {rows.map((p) => (
              <div key={p.label} className="grid grid-cols-[minmax(0,1fr)_100px] items-center gap-3">
                <div className="min-w-0">
                  <div className="truncate text-[13px] text-white" title={p.label}>{p.label}</div>
                  <div className="mt-1 flex h-2.5">
                    <div className="h-2.5 rounded-full" style={{ width: `${(Math.abs(p.value) / max) * 100}%`, background: p.value >= 0 ? '#c9f0d6' : '#ffb4a3' }} />
                  </div>
                </div>
                <span className={`text-right text-[14px] font-semibold ${p.value >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc4b8]'}`}>{signed(p.value)}</span>
              </div>
            ))}
            {change !== null && (
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_100px] gap-3 border-t border-white/20 pt-2.5">
                <span className="text-[13px] font-semibold">Total</span>
                <span className="text-right text-[15px] font-semibold">{signed(change)}</span>
              </div>
            )}
          </div>
        )}
        {!empty && <p className="mt-3 text-[12px] text-[#e0cfbd]">Vert : ce qui a fait monter ton patrimoine. Rouge : ce qui l’a fait baisser.</p>}
      </div>
    </section>
  );
}
