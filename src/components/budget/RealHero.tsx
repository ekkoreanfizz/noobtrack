import { eur0, fr } from '@/format';
import type { RealOp } from '@/types';
import type { RealMonth } from '@/budgetReal';
import BudgetFlow, { type FlowGroup, type FlowItem } from '@/components/BudgetFlow';
import BudgetRing from '@/components/budget/BudgetRing';
import { Switch } from '@/components/budget/BudgetDrawing';
import { useLocalStorage } from '@/useLocalStorage';
import type { MonthTotals } from '@/budgetYear';
import { BAND, MonthNav, MONTHS } from '@/components/budget/BudgetHero';

const monthOf = (r: RealMonth) => MONTHS[Number(r.ym.slice(5)) - 1];
const signed = (v: number) => `${v < 0 ? '−' : ''}${eur0(Math.abs(v))}`;

function Row({ label, value, plan, color, title, over = false }: { label: string; value: number; plan: number; color: string; title: string; /** Above what was planned: the excess shows, in the bar and in euros. */ over?: boolean }) {
  const excess = over && plan > 0;
  const share = plan > 0 ? Math.max(0, Math.min(100, (value / plan) * 100)) : value > 0 ? 100 : 0;
  return (
    <div title={title}>
      <div className="num flex items-baseline justify-between gap-3 text-[14px]">
        <span className="font-medium">{label}</span>
        <span>{excess && <b className="mr-3 font-medium text-[#ffc4b8]">+{eur0(value - plan)}</b>}<b className="font-medium">{eur0(value)}</b> <span className="text-[#e9dccd]">{plan > 0 ? `sur ${eur0(plan)} prévus` : '· rien de prévu'}</span></span>
      </div>
      <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-white/[0.16]">
        {excess ? <div className="flex h-full gap-[3px]"><i className="bg-[#ffb4a3]/50" style={{ width: `${(plan / value) * 100}%` }} /><i className="flex-1 bg-[#ff8f78]" /></div>
          : <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${share}%`, background: color }} />}
      </div>
    </div>
  );
}

/** Band of a month whose statement is imported: what was really left, against what was planned. */
export default function RealHero({ real, drawn, plan, before, onIncome, year, month, onMonth, canBack, canNext }: {
  real: RealMonth; /** Real amounts of the month, for the ring and the flow. */ drawn: { received: number; incomes: FlowItem[]; groups: FlowGroup[] }; plan: MonthTotals; /** The imported months just before, the latest first. */ before: RealMonth[];
  /** The transfer received is an income after all. */
  onIncome: (op: RealOp) => void;
  year: number; month: number; onMonth: (m: number) => void; canBack: boolean; canNext: boolean;
}) {
  const name = MONTHS[month], de = /^[aeiou]/.test(name) ? 'd’' : 'de ';
  const [view, setView] = useLocalStorage<'compare' | 'ring' | 'flow'>('noobtrack-budget-dessin-releve', 'compare');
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
      <div className="flex min-w-0 flex-col justify-center gap-6">
        <div className="num flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] text-[#e9dccd]"><p>{view === 'compare' ? `${name.replace(/^./, (c) => c.toUpperCase())}, comparé à ton budget` : `Où est allé ton argent en ${name}`}</p><Switch band label="Affichage du mois" options={[['compare', 'Comparé'], ['ring', 'Anneau'], ['flow', 'Flux']]} value={view} onPick={setView} /><p className="text-[12.5px]">D’après ton relevé {de}{name}, {real.ops} opération{real.ops > 1 ? 's' : ''}.</p></div>
        {view === 'ring' ? <BudgetRing income={drawn.received} center={drawn.received > real.income ? 'reçus' : 'de revenus reçus'} groups={drawn.groups} /> : view === 'flow' ? <BudgetFlow incomes={drawn.incomes} groups={drawn.groups} detailed height={270} band /> : <>
        <Row label="Revenus" value={real.income} plan={plan.income} color="#c9f0d6" title="Opérations classées « Revenu » dans ton relevé" />
        <Row over={real.spent > plan.fixed + plan.courantes + 1} label="Dépenses" value={real.spent} plan={plan.fixed + plan.courantes} color="#f0c674" title="Dépenses du relevé, remboursements déduits" />
        <Row label="Épargne versée" value={real.saved} plan={plan.savings} color="#c9f0d6" title="Versements notés dans l’appli sur les comptes reliés à ton budget" />
        </>}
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
