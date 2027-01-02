import type { BracketDetail } from '@/tax';
import { eur0, fr } from '@/format';
import type { yearWithheld } from '@/withheld';

const pct = (v: number, d = 1) => `${fr(v, d)}\u00a0%`;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2';

/** Shade of a rate in the bar: the higher the rate, the lighter. */
const SHADE: Record<number, string> = { 0: 'rgba(255,255,255,0.22)', 11: 'rgba(255,255,255,0.45)', 30: 'rgba(255,255,255,0.68)', 41: 'rgba(255,255,255,0.85)', 45: '#ffffff' };
const Fact = ({ label, value, hint }: { label: string; value: string; hint: string }) => (
  <div className={box} title={hint}><div className="text-xs text-[#e9dccd]">{label}</div><div className="num mt-0.5 text-[19px] font-semibold">{value}</div></div>
);

/** Band of the Fiscalité page: the tax and what it means, then the income in one bar: its brackets, or how far it is from the first euro of tax. */
export default function TaxHero({ back, year, income, final, without, saved, by, tmi, withheld, onAddRate, brackets, parts, bracketParts, decote, kids, kidsCapped, abattement, from, more }: {
  /** Credits beyond the tax, paid out. */ back: number;
  year: number; income: number; final: number; without: number; saved: number; /** What takes it off: « au PER », « aux dons »… */ by: string[]; tmi: number;
  /** Taken from the pay over the whole year, if known; else a way to say it (employees). */
  withheld: ReturnType<typeof yearWithheld>; onAddRate?: () => void;
  /** Brackets before the PER, per part (from the tax computation). */
  brackets: BracketDetail[]; parts: number; bracketParts: number; decote: number; abattement: string;
  /** Tax saved by the children's shares, and whether the law's cap applies. */
  kids: number; kidsCapped: boolean;
  /** Income from which there is something to pay. */
  from: number;
  /** Tax added by 1 000 € more income. */
  more: number;
}) {
  const avg = income > 0 ? (final / income) * 100 : 0, nothing = without < 0.5, rest = final - back - (withheld?.amount ?? 0);
  const rows = brackets.map((b) => ({ ...b, taxable: b.taxable * bracketParts, tax: b.tax * bracketParts })).filter((b) => b.taxable > 0.5);
  const scale = Math.max(from * 1.25, income);
  return (
    <section aria-label="Impôt estimé" className="page-band grid gap-8 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] p-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Impôt estimé pour toute l’année {year}</div>
        {income > 0 ? (
          <>
            <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(final)}</div>
            <p className="num mt-2 text-[17px] font-medium leading-snug">{back > 0.5 && !withheld ? `Pas d’impôt à payer, et ${eur0(back)} rendus par les impôts.` : final < 0.5 ? 'Tu n’as pas d’impôt à payer.' : `Soit ${eur0(final / 12)} par mois.`}</p>
            <p className="num mt-1 text-[13px] text-[#e9dccd]">Sur {eur0(income)} de revenu net imposable, {fr(parts, parts % 1 ? 1 : 0)} part{parts > 1 ? 's' : ''}.</p>
            <div className="num mt-3 flex flex-wrap gap-2 text-[12.5px]">
              {saved > 0.5 && <span className="rounded-full bg-white/15 px-2 py-0.5 font-medium text-[#c9f0d6]" title={`${eur0(without)} sans rien de tout cela`}>−{eur0(saved)} grâce {by.length > 1 ? `${by.slice(0, -1).join(', ')} et ${by[by.length - 1]}` : by[0]}</span>}
              {kids > 0.5 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#f1e6da]" title={kidsCapped ? 'L’avantage des parts des enfants a atteint le maximum prévu par la loi' : 'Déjà compté dans l’impôt affiché'}>enfants −{eur0(kids)}{kidsCapped ? ' (maximum)' : ''}</span>}
            </div>
            {withheld ? (
              <div className={`${box} num mt-auto`} title={withheld.exact ? 'Total de ta fiche de paie de décembre' : 'Estimation pour 12 mois, avec ce que dit ta fiche de paie'}>
                <div className="flex items-baseline justify-between gap-3 text-[13px] text-[#e9dccd]"><span>Pris sur ton salaire en {year}</span><span>{withheld.exact ? '' : 'environ '}{eur0(withheld.amount)}</span></div>
                <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-white/15 pt-1">
                  <span className="text-[13px]">{Math.abs(rest) < 1 ? 'Rien de plus à payer' : rest < 0 ? `On devrait te rendre, à l’été ${year + 1}` : `Restera à payer, en septembre ${year + 1}`}</span>
                  {Math.abs(rest) >= 1 && <span className="text-[19px] font-semibold">{eur0(Math.abs(rest))}</span>}
                </div>
              </div>
            ) : onAddRate && (
              <button type="button" onClick={onAddRate} className={`${box} mt-auto text-left text-[13px] hover:bg-white/15`}>
                <span className="block text-[#e9dccd]">Te restera-t-il quelque chose à payer ?</span><span className="font-medium">Ajoute ton taux, écrit sur ta fiche de paie ›</span>
              </button>
            )}
          </>
        ) : (
          <p className="mt-3 max-w-xs text-[14px] text-[#f1e6da]">Indique ton revenu net imposable dans « Ton foyer » : l’impôt, ta tranche et la revue se calculent tout de suite.</p>
        )}
      </div>
      {income > 0 && (
        <div className="flex min-w-0 flex-col">
          {nothing ? (
            <>
              <div className="text-[13px] text-[#e9dccd]">À partir de quand tu paierais</div>
              <div className="num relative my-auto h-12 translate-y-1">
                <div className="absolute inset-0 rounded-lg bg-white/10" />
                <div className="absolute inset-y-0 right-0 rounded-r-lg bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.18)_0_6px,transparent_6px_12px)]" style={{ left: `${(from / scale) * 100}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-lg bg-white/80" style={{ width: `${(income / scale) * 100}%` }} />
                <div className="absolute -bottom-7 text-[13px]" style={{ right: `${100 - (income / scale) * 100}%` }}>toi · {eur0(income)}</div>
                <div className="absolute -bottom-1 -top-3 w-0.5 bg-[#f3c98b]" style={{ left: `${(from / scale) * 100}%` }} />
                <div className="absolute -top-9 -translate-x-1/2 whitespace-nowrap text-[13px] font-medium text-[#f3c98b]" style={{ left: `${(from / scale) * 100}%` }}>impôt à partir d’environ {eur0(from)}</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Fact label="Tu peux encore gagner, sans impôt" value={`${eur0(from - income)} de plus`} hint="Revenu net imposable, sur l’année" />
                <Fact label="Pour 1 000 € gagnés en plus" value={more > 0.5 ? `${eur0(more)} d’impôt` : 'pas d’impôt'} hint="Impôt avec 1 000 € de revenu net imposable de plus" />
              </div>
            </>
          ) : (
            <>
              <div className="text-[13px] text-[#e9dccd]">Ton revenu, part par part · après abattement{abattement}{saved > 0.5 ? ', avant tes déductions' : ''}</div>
              <div className="num my-auto flex gap-1">
                {rows.map((b) => (
                  <div key={b.rate} className="min-w-0" style={{ flex: `${b.taxable} 1 0`, minWidth: 'min(120px, 18%)' }} title={b.to ? `De ${eur0(b.from * bracketParts)} à ${eur0(b.to * bracketParts)}` : `Au-delà de ${eur0(b.from * bracketParts)}`}>
                    <div className="grid h-14 place-items-center rounded-lg text-[14px] font-semibold" style={{ background: SHADE[b.rate] ?? SHADE[30], color: b.rate >= 30 ? 'rgb(var(--band-1))' : undefined }}>{b.rate}{'\u00a0'}%</div>
                    <div className="mt-2 text-[13px]">{eur0(b.taxable)}</div>
                    <div className="text-[13px] font-medium">{b.tax > 0.5 ? `${eur0(b.tax)} d’impôt` : 'pas d’impôt'}</div>
                  </div>
                ))}
              </div>
              {decote > 0.5 && <p className="num mb-3 text-[13px] text-[#e9dccd]">Puis {eur0(decote)} en moins : une remise automatique pour les petits impôts (la décote).</p>}
              <div className="grid grid-cols-3 gap-3">
                <Fact label="Pour 1 000 € gagnés en plus" value={`${eur0(more)} d’impôt`} hint="Impôt avec 1 000 € de revenu net imposable de plus" />
                <Fact label="Tranche la plus haute" value={pct(tmi, 0)} hint="Tranche marginale : seulement sur les derniers euros, et c’est ce que rapporte une déduction (PER)" />
                <Fact label="En moyenne" value={pct(avg)} hint="L’impôt final divisé par ton revenu net imposable" />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
