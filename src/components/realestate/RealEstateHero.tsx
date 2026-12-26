import { useMemo, useState } from 'react';
import type { RealEstateAsset } from '@/types';
import Amount from '@/components/Amount';
import { eur0 } from '@/format';
import { currentRemaining } from '@/realEstate';
import { lastPayment } from '@/loans';
import { monthlyBalance } from '@/components/realestate/figures';

const SLIDER = 'mt-2 h-7 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-white/25 [&::-webkit-slider-thumb]:-mt-2 [&::-webkit-slider-thumb]:h-[22px] [&::-webkit-slider-thumb]:w-[22px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md';
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${eur0(Math.abs(n))}`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5';
const Fact = ({ name, title, children }: { name: string; title: string; children: React.ReactNode }) => (
  <div className={box} title={title}><div className="text-xs text-[#e9dccd]">{name}</div><div className="mt-0.5 text-[19px] font-semibold">{children}</div></div>
);

/** Band of the Immobilier page: what is really owned, and year by year how it grows as the loans are repaid. */
export default function RealEstateHero({ assets, today }: { assets: RealEstateAsset[]; today: Date }) {
  const gross = assets.reduce((s, a) => s + a.estimatedValue, 0);
  const debt = assets.reduce((s, a) => s + currentRemaining(a, today), 0);
  const month = assets.reduce((s, a) => s + monthlyBalance(a, today), 0);
  const thisYear = today.getFullYear();
  /** Share owned in each year, at today's prices, until the last payment. */
  const shares = useMemo(() => {
    const ends = assets.filter((a) => currentRemaining(a, today) > 0).map((a) => lastPayment(a, today)).filter((x): x is string => !!x).sort();
    const last = ends.at(-1);
    if (!last || !(gross > 0)) return [];
    const n = Math.min(35, Math.ceil(((Number(last.slice(0, 4)) - thisYear) * 12 + Number(last.slice(5, 7)) - 1 - today.getMonth()) / 12));
    return Array.from({ length: n + 1 }, (_, y) => {
      const at = new Date(thisYear + y, today.getMonth(), 15);
      return Math.max(0, Math.min(1, 1 - assets.reduce((s, a) => s + currentRemaining(a, at), 0) / gross));
    });
  }, [assets, gross, thisYear, today]);
  const [picked, setPicked] = useState(0);
  const year = Math.min(picked, Math.max(0, shares.length - 1));
  const pct = `${Math.round((shares[year] ?? 1) * 100)}\u00a0%`;

  return (
    <section aria-label="Immobilier" className="page-band grid gap-x-10 gap-y-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{debt > 0 ? 'À toi, crédits déduits' : 'À toi, sans crédit'}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={gross - debt} /></div>
        <div className="num amount-boxes band-foot mt-4 gap-2.5">
          <Fact name="Valeur" title="Prix auquel tes biens se vendraient, d’après tes estimations"><Amount value={gross} /></Fact>
          <Fact name="Reste dû" title="Capital restant dû, recalculé chaque mois"><Amount value={debt} /></Fact>
          <Fact name="Par mois" title="Loyers reçus, moins les mensualités, les assurances et les charges">{signed(month)}</Fact>
        </div>
      </div>
      {shares.length > 1 && (
        <div className="flex min-w-0 flex-col">
          <p className="num text-[15px]" aria-live="polite">{year === 0 ? <>Aujourd’hui, <b className="font-semibold">{pct}</b> de tes biens est à toi</> : <>En {thisYear + year}, <b className="font-semibold">{pct}</b> à toi si les prix ne bougent pas</>}</p>
          <div className="mt-3 flex min-h-32 flex-1 items-stretch gap-0.5 sm:gap-1">
            {shares.map((s, y) => (
              <button key={y} type="button" tabIndex={-1} aria-hidden onClick={() => setPicked(y)} className={`group relative min-w-0 flex-1 overflow-hidden rounded-[5px] transition-colors ${y === year ? 'bg-white/35' : 'bg-white/15'}`}>
                <i className={`absolute inset-x-0 bottom-0 bg-[#c4cf8f] transition-[height,opacity] duration-500 group-hover:opacity-100 ${y === year ? 'opacity-100' : 'opacity-60'}`} style={{ height: `${s * 100}%` }} />
              </button>
            ))}
          </div>
          <input type="range" min={0} max={shares.length - 1} value={year} onChange={(e) => setPicked(Number(e.target.value))} aria-label="Année" aria-valuetext={`${thisYear + year}, ${pct} à toi`} className={SLIDER} />
          <div className="num flex justify-between text-[13px] text-[#e9dccd]"><span>Aujourd’hui</span><span>{thisYear + shares.length - 1}</span></div>
        </div>
      )}
    </section>
  );
}
