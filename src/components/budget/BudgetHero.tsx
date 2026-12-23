import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { chartTip } from '@/components/ChartTip';
import { eur0, fr } from '@/format';
import type { MonthTotals } from '@/budgetYear';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const PARTS = [
  { key: 'fixed', label: 'Fixes', color: '#e3b5d3' },
  { key: 'courantes', label: 'Courantes', color: '#f0c674' },
  { key: 'savings', label: 'Épargne', color: '#c9f0d6' },
  { key: 'reste', label: 'Reste libre', color: '#e8d5c0' },
] as const;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const arrow = 'grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30';

/** Band of the Budget page: what is left of the month, how the income is split, and the free money month by month. */
export default function BudgetHero({ year, month, totals, year12, editType, paid, scheduled, onMonth, right, pace }: {
  year: number; month: number; totals: MonthTotals; year12: MonthTotals[]; editType: boolean;
  /** Savings already paid in and scheduled this month (accounts linked to the lines). */
  paid: number; scheduled: number; onMonth: (m: number) => void; right?: ReactNode;
  /** Day of the month and days in it, for the money left per day (current month only). */
  pace?: { day: number; days: number };
}) {
  const { income, fixed, courantes, savings, reste } = totals;
  const rate = income > 0 ? (savings / income) * 100 : 0;
  const spent = fixed + courantes;
  const split = income > 0 ? PARTS.map((p) => ({ ...p, value: Math.max(0, totals[p.key]) })).filter((p) => p.value > 0) : [];
  const splitTotal = split.reduce((s, p) => s + p.value, 0);
  const bars = year12.map((t) => ({ label: SHORT[t.month], value: Math.round(t.reste), month: t.month }));
  const yearReste = year12.reduce((s, t) => s + t.reste, 0);

  return (
    <section aria-label="Budget du mois" className="grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="min-w-0">
        {editType ? (
          <div className="text-[13px] text-[#e9dccd]">Budget type · utilisé par les mois sans montants à eux</div>
        ) : (
          <div className="flex items-center gap-2 text-[13px] text-[#e9dccd]">
            <button type="button" onClick={() => onMonth(month - 1)} disabled={month === 0} aria-label="Mois précédent" className={arrow}><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-[118px] text-center font-semibold text-white">{MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1)} {year}</span>
            <button type="button" onClick={() => onMonth(month + 1)} disabled={month === 11} aria-label="Mois suivant" className={arrow}><ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
        <div className="mt-3 text-[13px] text-[#e9dccd]">{reste >= 0 ? 'Reste libre ce mois' : 'Il manque ce mois'}</div>
        <div className={`font-display num mt-0.5 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px] ${reste < 0 ? 'text-[#ffc4b8]' : ''}`}>{reste < 0 ? '−' : ''}{eur0(Math.abs(reste))}</div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {income > 0 && <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-[#c9f0d6]" title="Épargne prévue divisée par les revenus du mois">taux d’épargne {fr(rate, 1)}{'\u00a0'}%</span>}
          {!editType && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]" title="Un mois suit le budget type tant que tu ne modifies pas ses montants">{totals.custom ? 'montants propres à ce mois' : 'suit le budget type'}</span>}
        </div>
        {splitTotal > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" title="Part de tes revenus du mois">
              {split.map((p) => <i key={p.key} style={{ width: `${(p.value / splitTotal) * 100}%`, background: p.color }} />)}
            </div>
            <div className="num mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {split.map((p) => <span key={p.key} className="whitespace-nowrap"><span style={{ color: p.color }}>●</span> {p.label}{'\u00a0'}{Math.round((p.value / splitTotal) * 100)}{'\u00a0'}%</span>)}
            </div>
          </>
        )}
        {pace && !editType && (() => {
          const left = Math.max(1, pace.days - pace.day + 1);
          return (
            <div className="num mt-4 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title="Reste libre du mois divisé par les jours qui restent, aujourd’hui compris">
              <div className="flex items-baseline justify-between gap-2"><span className="text-xs text-[#e9dccd]">À dépenser par jour</span><span className="text-[11.5px] text-[#e9dccd]">jour {pace.day} sur {pace.days}</span></div>
              <div className="mt-0.5 flex items-baseline gap-2"><span className="text-[19px] font-semibold">{eur0(Math.max(0, reste) / left)}</span><span className="text-[12px] text-[#e9dccd]">pendant {left} jour{left > 1 ? 's' : ''}</span></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-white" style={{ width: `${(pace.day / pace.days) * 100}%` }} /></div>
            </div>
          );
        })()}
        <div className="num mt-2.5 grid grid-cols-3 gap-2">
          <div className={box} title="Net versé du mois, loyers de l’Immobilier compris"><div className="text-xs text-[#e9dccd]">Revenus</div><div className="mt-0.5 text-[17px] font-semibold">{eur0(income)}</div><div className="text-[11.5px] text-[#e9dccd]">ce mois</div></div>
          <div className={box} title={`${eur0(fixed)} de dépenses fixes et ${eur0(courantes)} de dépenses courantes`}><div className="text-xs text-[#e9dccd]">Dépenses</div><div className="mt-0.5 text-[17px] font-semibold">{eur0(spent)}</div><div className="text-[11.5px] text-[#e9dccd]">{eur0(fixed)} fixes</div></div>
          <div className={box} title={editType ? 'Épargne prévue chaque mois' : `Prévu : ${eur0(savings)}. Versé : ${eur0(paid)}${scheduled > 0 ? `, programmé : ${eur0(scheduled)}` : ''}`}>
            <div className="text-xs text-[#e9dccd]">Épargne</div>
            <div className="mt-0.5 text-[17px] font-semibold">{eur0(editType ? savings : paid + scheduled)}</div>
            {!editType && <div className="text-[11.5px] text-[#e9dccd]">sur {eur0(savings)}</div>}
          </div>
        </div>
      </div>
      {right ?? <div className="min-w-0">
        <div className="num text-[13px] text-[#e9dccd]">Reste libre prévu, mois par mois · <b className="font-semibold text-white">{eur0(yearReste)}</b> sur l’année</div>
        <div className="mt-2 h-[270px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bars} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
              <YAxis hide />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.08)' }} content={chartTip({ title: (l) => String(l), value: (v) => eur0(v), name: () => 'Reste libre' })} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {bars.map((b) => <Cell key={b.month} onClick={() => !editType && onMonth(b.month)} className={editType ? '' : 'cursor-pointer'} fill={b.value < 0 ? '#ffb4a3' : !editType && b.month === month ? '#ffffff' : 'rgba(255,255,255,0.35)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[12px] text-[#e0cfbd]">Clique sur un mois pour l’ouvrir. Une prime versée une fois par an fait monter son mois.</p>
      </div>}
    </section>
  );
}
