import { eur0, fr } from '@/format';
import type { RealOp } from '@/types';
import type { RealMonth } from '@/budgetReal';
import type { FlowGroup, FlowItem } from '@/components/BudgetFlow';
import { BandDrawing } from '@/components/budget/BudgetDrawing';
import type { MonthTotals } from '@/budgetYear';
import { BAND, MonthNav, MONTHS } from '@/components/budget/BudgetHero';

const monthOf = (r: RealMonth) => MONTHS[Number(r.ym.slice(5)) - 1];
const signed = (v: number) => `${v < 0 ? '−' : ''}${eur0(Math.abs(v))}`;

/** Band of a month whose statement is imported: what was really left, against what was planned. */
export default function RealHero({ real, drawn, plan, before, onIncome, year, month, onMonth, canBack, canNext }: {
  real: RealMonth; /** Real amounts of the month, for the ring and the flow. */ drawn: { received: number; incomes: FlowItem[]; groups: FlowGroup[] }; plan: MonthTotals; /** The imported months just before, the latest first. */ before: RealMonth[];
  /** The transfer received is an income after all. */
  onIncome: (op: RealOp) => void;
  year: number; month: number; onMonth: (m: number) => void; canBack: boolean; canNext: boolean;
}) {
  const name = MONTHS[month], de = /^[aeiou]/.test(name) ? 'd’' : 'de ';
  const gap = real.left - plan.reste;
  // Without any income found, « left » would mean nothing: the band says what was spent.
  const planned: [string, number][] = [['Fixes', plan.fixed], ['Courantes', plan.courantes], ['Épargne', plan.savings]];
  const known = real.income > 0, big = known ? real.left : real.spent;
  return (
    <section aria-label="Budget du mois" className={BAND}>
      <div className="flex min-w-0 flex-col items-start">
        <MonthNav year={year} month={month} onMonth={onMonth} canBack={canBack} canNext={canNext} />
        <div className="mt-3 text-[13px] text-[#e9dccd]" title={known ? 'Revenus du relevé, moins les dépenses du relevé, moins l’épargne versée sur tes comptes' : 'Dépenses du relevé, remboursements déduits'}>{!known ? `Dépensé en ${name}` : real.left >= 0 ? `Ce qu’il t’est resté en ${name}` : `Dépensé en trop en ${name}`}</div>
        <div className={`font-display num mt-0.5 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px] ${known && real.left < 0 ? 'text-[#ffc4b8]' : ''}`}>{signed(big)}</div>
        <div className="num mt-2 flex flex-wrap gap-2 text-[12.5px]">
          {real.income > 0 && real.saved > 0 && <span className="rounded-full bg-white/15 px-2 py-0.5 font-medium text-[#c9f0d6]" title="Épargne versée divisée par les revenus du mois">{fr((real.saved / real.income) * 100, 0)}{'\u00a0'}% mis de côté</span>}
          {known && plan.income > 0 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#f1e6da]" title={`Prévu dans ton budget : ${signed(plan.reste)}`}>{Math.abs(gap) < 1 ? 'comme prévu' : `${eur0(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'} que prévu`}</span>}
        </div>
        {before.length > 0 && <p className="num mt-4 text-[13px] text-[#e9dccd]">{before.map((b, i) => <span key={b.ym}>{i ? ' · en ' : 'En '}{monthOf(b)} : <b className="font-medium text-white">{signed(b.left)}</b></span>)}</p>}
        {plan.income > 0 && (
          <div className="band-foot w-full">
            <p className="text-[12.5px] text-[#e9dccd]">Ton budget prévu, en part de tes revenus</p>
            <div className="num amount-boxes mt-2 gap-2">
              {planned.map(([label, v]) => <div key={label} className="rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2"><div className="text-xs text-[#e9dccd]">{label}</div><div className="mt-0.5 text-[17px] font-medium">{fr((v / plan.income) * 100, 0)}{'\u00a0'}%</div><div className="text-[11.5px] text-[#e9dccd]">{eur0(v)}</div></div>)}
            </div>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <BandDrawing title="Où est allé ton argent" hint={`D’après ton relevé ${de}${name}, ${real.ops} opération${real.ops > 1 ? 's' : ''}`} income={drawn.received} center={drawn.received > real.income ? 'reçus' : 'de revenus reçus'} incomes={drawn.incomes} groups={drawn.groups} />
        {real.received && real.income + 1 < plan.income ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2 text-[13px]">
            <span className="num min-w-0 flex-1">Virement reçu de <b className="font-medium">{real.received.label}</b>, {eur0(real.received.amount)} : pas compté pour l’instant. C’est un revenu ?</span>
            <button type="button" onClick={() => onIncome(real.received!)} title="Il sera compté dans tes revenus, ce mois-ci et sur les prochains relevés" className="rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-[rgb(var(--band-1))] hover:bg-white/90">Oui, le compter</button>
          </div>
        ) : !known && <p className="text-[12.5px] text-[#ffe0b0]">Aucun revenu repéré dans ce relevé : vérifie la catégorie de ton salaire dans les opérations.</p>}
        {real.unlinked.length > 0 && <p className="text-[12.5px] text-[#ffe0b0]">Versements pas comptés pour {real.unlinked.join(', ')} : choisis le compte dans « Mes montants prévus ».</p>}
        {Math.abs(real.transfers) >= 1 && !(real.received && real.income + 1 < plan.income) && <p className="num text-[12.5px] text-[#e9dccd]">{eur0(Math.abs(real.transfers))} de virements {real.transfers < 0 ? 'envoyés' : 'reçus'} laissés de côté : ni dépense, ni revenu.</p>}
      </div>
    </section>
  );
}
