import type { LoanView } from '@/loans';
import { BAND_CLASS } from '@/components/market/SessionBand';
import { AloneBand } from '@/components/credits/AloneLoan';
import { eur0, fr } from '@/format';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const monthYear = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const COLORS = ['#c4cf8f', '#e8d5c0', '#8fc1d6', '#e3b5d3', '#f0c674'];
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2';
const monthNo = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));

/** Band of « Crédits »: what is left to repay, what it costs each month, and when each loan ends. */
export default function CreditsHero({ loans, income, today }: { loans: LoanView[]; income: number; today: Date }) {
  const due = loans.reduce((s, l) => s + l.due, 0);
  const monthly = loans.reduce((s, l) => s + l.monthly, 0);
  const insured = loans.some((l) => l.insurance > 0);
  const now = today.getFullYear() * 12 + today.getMonth() + 1;
  const dated = loans.filter((l) => l.end).sort((a, b) => a.end!.localeCompare(b.end!));
  const last = dated.at(-1)?.end;
  const span = last ? Math.max(1, monthNo(last) - now) : 1;
  const share = income > 0 ? (monthly / income) * 100 : null;
  return (
    <section aria-label="Tes crédits" className={`${BAND_CLASS} page-band grid gap-6 lg:gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]`}>
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Il te reste à rembourser · {loans.length} crédit{loans.length > 1 ? 's' : ''}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{eur0(due)}</div>
        <div className="num amount-boxes band-foot mt-4 gap-2">
          <div className={box} title="Total des mensualités de tes crédits en cours">
            <div className="text-xs text-[#e9dccd]">Par mois</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(monthly)}</div>
            <div className="text-xs text-[#e9dccd]">{insured ? 'assurance comprise' : 'sans assurance notée'}</div>
          </div>
          <div className={box} title="Tes mensualités, assurance comprise, divisées par tes revenus du Budget (loyers perçus compris). Pour un nouveau prêt immobilier, les banques visent en général 35 % au plus ; leur calcul peut être un peu différent.">
            <div className="text-xs text-[#e9dccd]">Part de tes revenus</div><div className="mt-0.5 text-[19px] font-semibold">{share === null ? '—' : `${fr(share, 0)}\u00a0%`}</div>
            <div className="text-xs text-[#e9dccd]">{share === null ? 'note tes revenus dans Budget' : `sur ${eur0(income)} par mois`}</div>
          </div>
        </div>
      </div>
      {loans.length === 1 && last ? <AloneBand loan={loans[0]} today={today} /> : <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Quand seras-tu libéré ?</div>
        {last ? (
          <div className="my-auto pt-3">
            <ul className="flex flex-col gap-4">
              {dated.map((l) => {
                const w = Math.max(2, ((monthNo(l.end!) - now) / span) * 100);
                return (
                  <li key={l.id}>
                    <div className="num flex justify-between gap-3 text-[13.5px]"><span className="min-w-0 truncate font-medium">{l.name}</span><span className="shrink-0 text-[#e9dccd]">{monthYear(l.end!)}</span></div>
                    <div className="mt-2 h-3 rounded-full bg-white/15"><div className="h-3 rounded-full transition-[width] duration-500" style={{ width: `${w}%`, background: COLORS[loans.indexOf(l) % COLORS.length] }} /></div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex justify-between text-xs text-[#e9dccd]"><span>aujourd’hui</span><span>{monthYear(last)}</span></div>
          </div>
        ) : null}
        {dated.length < loans.length && <p className="mt-3 text-[13px] text-[#e9dccd]">{loans.filter((l) => !l.end).map((l) => l.name).join(', ')} : complète la mensualité et la durée pour connaître la fin.</p>}
      </div>}
    </section>
  );
}
