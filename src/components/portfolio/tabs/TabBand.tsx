import type { ReactNode } from 'react';

type Tone = 'up' | 'down';
const TONES = { up: 'text-[#c9f0d6]', down: 'text-[#ffc9c2]' };
export const toneOf = (v: number): Tone | undefined => (v > 0.5 ? 'up' : v < -0.5 ? 'down' : undefined);
/** Text on the band. */
export const BAND_SOFT = 'text-[#e9dccd]';

/**
 * The coloured band on top of an Investissements tab (Performance, Mon risque, Dividendes): one main figure, then what goes with it.
 * Lower than the pages' own bands (`page-band`): it holds figures only, the curves stay in their cards.
 */
export default function TabBand({ name, label, value, tone, note, title, children, foot }: { name: string; label: ReactNode; value: ReactNode; tone?: Tone; note?: ReactNode; title?: string; children?: ReactNode; foot?: ReactNode }) {
  return (
    <section aria-label={name} className="rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-5 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7">
      <div className="grid items-center gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div title={title} className="min-w-0">
          <div className={`text-[13px] ${BAND_SOFT}`}>{label}</div>
          <div className={`font-display num mt-0.5 whitespace-nowrap text-[42px] font-semibold leading-tight tracking-tight ${tone ? TONES[tone] : 'text-white'}`}>{value}</div>
          {note && <div className={`num mt-0.5 text-[13px] ${BAND_SOFT}`}>{note}</div>}
        </div>
        {children}
      </div>
      {foot && <p className={`mt-4 border-t border-white/15 pt-3 text-[12.5px] ${BAND_SOFT}`}>{foot}</p>}
    </section>
  );
}

/** The boxes of the band, all of the same width. */
export function BandBoxes({ children }: { children: ReactNode }) {
  return <div className="amount-boxes grid auto-cols-fr gap-3 sm:grid-flow-col">{children}</div>;
}
