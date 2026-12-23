import type { ReactNode } from 'react';
import type { BracketDetail } from '@/tax';
import { eur0, fr } from '@/format';

const pct = (v: number, d = 1) => `${fr(v, d)}\u00a0%`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';

/** Band of the Fiscalité page: estimated tax, what the PER and gifts save, marginal and average rates, and the income bracket by bracket. */
export default function TaxHero({ year, income, final, without, saved, tmi, brackets, parts, decote, abattement, right, single }: {
  year: number; income: number; final: number; without: number; saved: number; tmi: number;
  /** Brackets before the PER, per part (from the tax computation). */
  brackets: BracketDetail[]; parts: number; decote: number; abattement: string; right?: ReactNode; single?: boolean;
}) {
  const avg = income > 0 ? (final / income) * 100 : 0;
  const rows = brackets.map((b) => ({ ...b, taxable: b.taxable * parts, tax: b.tax * parts }));
  const maxTaxable = Math.max(1, ...rows.map((b) => b.taxable));
  const range = (b: BracketDetail) => (b.to ? `de ${eur0(b.from * parts)} à ${eur0(b.to * parts)}` : `au-delà de ${eur0(b.from * parts)}`);

  return (
    <section aria-label="Impôt estimé" className={`grid gap-6 rounded-2xl border-[1.5px] border-[#4a3222] bg-[linear-gradient(135deg,#4a3222_0%,#6b4a32_60%,#7d5a3f_100%)] px-6 py-6 text-white shadow-[0_3px_0_#3a2618,0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 ${single ? '' : 'lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]'}`}>
      <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Impôt sur le revenu estimé · revenus {year}</div>
        {income > 0 ? (
          <>
            <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(final)}</div>
            <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
              {saved > 0.5
                ? <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#c9f0d6]" title={`${eur0(without)} sans PER ni dons`}>−{eur0(saved)} grâce au PER et aux dons</span>
                : <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]">sans PER ni dons</span>}
              {decote > 0.5 && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]" title="Réduction automatique pour les impôts faibles">décote −{eur0(decote)}</span>}
            </div>
            <div className="num mt-5 grid grid-cols-2 gap-2.5">
              <div className={box} title="Le taux de la tranche la plus haute atteinte : c’est lui qui compte pour une déduction (PER) ou un revenu en plus">
                <div className="text-xs text-[#e9dccd]">Tranche marginale</div><div className="mt-0.5 text-[19px] font-semibold">{pct(tmi, 0)}</div>
              </div>
              <div className={box} title="L’impôt final divisé par ton revenu net imposable">
                <div className="text-xs text-[#e9dccd]">Taux moyen</div><div className="mt-0.5 text-[19px] font-semibold">{pct(avg)}</div>
              </div>
            </div>
            <div className="num mt-2.5 text-[12.5px] text-[#e9dccd]">Sur {eur0(income)} de revenu net imposable, {fr(parts, parts % 1 ? 1 : 0)} part{parts > 1 ? 's' : ''}.</div>
          </>
        ) : (
          <p className="mt-3 max-w-xs text-[14px] text-[#f1e6da]">Indique ton revenu net imposable dans « Ton foyer » : l’impôt, ta tranche et la revue se calculent tout de suite.</p>
        )}
      </div>
      {income > 0 && right ? right : <div className="min-w-0">
        <div className="text-[13px] text-[#e9dccd]">Ton revenu tranche par tranche · après abattement{abattement}, avant PER</div>
        <div className="num mt-3 flex flex-col gap-2">
          {rows.map((b) => {
            const on = b.taxable > 0.5;
            const top = on && b.rate === tmi;
            return (
              <div key={b.rate} className={`grid grid-cols-[52px_minmax(0,1fr)_110px] items-center gap-3 ${on ? '' : 'opacity-45'}`}>
                <span className={`rounded-full px-2 py-0.5 text-center text-[12.5px] font-semibold ${top ? 'bg-white text-[#4a3222]' : 'bg-white/12 text-white'}`}>{b.rate}{'\u00a0'}%</span>
                <div className="min-w-0">
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-2.5 rounded-full" style={{ width: `${(b.taxable / maxTaxable) * 100}%`, background: top ? '#ffffff' : 'rgba(255,255,255,0.55)' }} /></div>
                  <div className="mt-0.5 truncate text-[11.5px] text-[#e0cfbd]">{range(b)}{on ? ` · ${eur0(b.taxable)} de ton revenu` : ''}</div>
                </div>
                <span className="text-right text-[13px] font-semibold">{on ? (b.tax > 0.5 ? `${eur0(b.tax)} d’impôt` : 'pas d’impôt') : '—'}</span>
              </div>
            );
          })}
        </div>
        {income > 0 && <p className="mt-3 text-[12px] text-[#e0cfbd]">Chaque tranche n’est taxée qu’à son taux : passer dans la tranche du dessus ne change que les euros au-dessus du seuil.</p>}
      </div>}
    </section>
  );
}
