import { ChevronLeft, ChevronRight } from 'lucide-react';
import MonthBars from '@/components/budget/MonthBars';
import { eur0, fr } from '@/format';
import { lowerSavings, type MonthTotals } from '@/budgetYear';

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const PARTS = [
  { key: 'fixed', label: 'Fixes', color: '#e3b5d3' },
  { key: 'courantes', label: 'Courantes', color: '#f0c674' },
  { key: 'savings', label: 'Épargne', color: '#c9f0d6' },
  { key: 'reste', label: 'Reste libre', color: '#e8d5c0' },
] as const;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const arrow = 'grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30';

export const BAND = 'page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]';

/** ‹ Novembre 2026 › */
export function MonthNav({ year, month, onMonth, canBack, canNext }: { year: number; month: number; onMonth: (m: number) => void; canBack: boolean; canNext: boolean }) {
  return (
    <div className="flex items-center gap-2 text-[13px] text-[#e9dccd]">
      <button type="button" onClick={() => onMonth(month - 1)} disabled={!canBack} aria-label="Mois précédent" className={arrow}><ChevronLeft className="h-4 w-4" /></button>
      <span className="min-w-[118px] text-center font-semibold text-white">{MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1)} {year}</span>
      <button type="button" onClick={() => onMonth(month + 1)} disabled={!canNext} aria-label="Mois suivant" className={arrow}><ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}

/** Band of the Budget page: what is left of the month, how the income is split, and the free money month by month. */
export default function BudgetHero({ year, month, totals, year12, editType, paid, scheduled, onMonth, canBack, canNext }: {
  year: number; month: number; totals: MonthTotals; year12: MonthTotals[]; editType: boolean;
  /** Savings already paid in and scheduled this month (accounts linked to the lines). */
  paid: number; scheduled: number; onMonth: (m: number) => void; canBack: boolean; canNext: boolean;
}) {
  const { income, fixed, courantes, savings, reste } = totals;
  const rate = income > 0 ? (savings / income) * 100 : 0;
  const spent = fixed + courantes;
  const split = income > 0 ? PARTS.map((p) => ({ ...p, value: Math.max(0, totals[p.key]) })).filter((p) => p.value > 0) : [];
  const splitTotal = split.reduce((s, p) => s + p.value, 0);
  const yearReste = year12.reduce((s, t) => s + t.reste, 0);

  return (
    <section aria-label="Budget du mois" className={BAND}>
      <div className="flex min-w-0 flex-col">
        {editType ? (
          <div className="text-[13px] text-[#e9dccd]">Budget type · utilisé par les mois sans montants à eux</div>
        ) : (
          <MonthNav year={year} month={month} onMonth={onMonth} canBack={canBack} canNext={canNext} />
        )}
        <div className="mt-3 text-[13px] text-[#e9dccd]">{reste >= 0 ? 'Reste libre prévu ce mois' : 'Il manque, d’après tes montants prévus'}</div>
        <div className={`font-display num mt-0.5 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px] ${reste < 0 ? 'text-[#ffc4b8]' : ''}`}>{reste < 0 ? '−' : ''}{eur0(Math.abs(reste))}</div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {reste < 0 && savings > 0 && <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#ffc4b8]" title={`Tes revenus moins tes dépenses ne couvrent pas les ${eur0(savings)} d’épargne prévus`}>épargne prévue : pas tenable</span>}
          {income > 0 && reste >= 0 && <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#c9f0d6]" title="Épargne prévue divisée par les revenus du mois">taux d’épargne {fr(rate, 1)}{'\u00a0'}%</span>}
          {!editType && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]" title="Un mois suit le budget type tant que tu ne modifies pas ses montants">{totals.custom ? 'montants propres à ce mois' : 'suit le budget type'}</span>}
        </div>
        {splitTotal > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" title="Part de tes revenus du mois">
              {split.map((p) => <i key={p.key} className="transition-[width] duration-500" style={{ width: `${(p.value / splitTotal) * 100}%`, background: p.color }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {split.map((p) => <span key={p.key} className="whitespace-nowrap"><span style={{ color: p.color }}>●</span> {p.label}{'\u00a0'}{Math.round((p.value / splitTotal) * 100)}{'\u00a0'}%</span>)}
            </div>
          </>
        )}
        <div className="num amount-boxes band-foot mt-4 gap-2">
          <div className={box} title="Net versé du mois, loyers de l’Immobilier compris"><div className="text-xs text-[#e9dccd]">Revenus</div><div className="mt-0.5 text-[17px] font-semibold">{eur0(income)}</div><div className="text-[11.5px] text-[#e9dccd]">ce mois</div></div>
          <div className={box} title={`${eur0(fixed)} de dépenses fixes et ${eur0(courantes)} de dépenses courantes`}><div className="text-xs text-[#e9dccd]">Dépenses</div><div className="mt-0.5 text-[17px] font-semibold">{eur0(spent)}</div><div className="text-[11.5px] text-[#e9dccd]">{eur0(fixed)} fixes</div></div>
          <div className={box} title={editType ? 'Épargne prévue chaque mois' : `Prévu : ${eur0(savings)}. Versé : ${eur0(paid)}${scheduled > 0 ? `, programmé : ${eur0(scheduled)}` : ''}`}>
            <div className="text-xs text-[#e9dccd]">Épargne</div>
            <div className="mt-0.5 text-[17px] font-semibold">{eur0(editType ? savings : paid + scheduled)}</div>
            {!editType && <div className="text-[11.5px] text-[#e9dccd]">sur {eur0(savings)}</div>}
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="num text-[13px] text-[#e9dccd]">Reste libre prévu, mois par mois · <b className="font-semibold text-white">{eur0(yearReste)}</b> sur l’année</div>
        <div className="mt-2 min-h-[200px] flex-1"><MonthBars band height="100%" months={year12.map((t) => ({ month: t.month, value: t.reste }))} current={editType ? undefined : month} onMonth={editType ? undefined : onMonth} /></div>
        {lowerSavings(totals) ? <p className="num mt-1 text-[13px] text-[#ffe0b0]">{lowerSavings(totals)}</p> : <p className="mt-1 text-[12px] text-[#e0cfbd]">Clique sur un mois pour l’ouvrir. Une prime versée une fois par an fait monter son mois.</p>}
      </div>
    </section>
  );
}
