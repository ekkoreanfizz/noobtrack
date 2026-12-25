import { useEffect, useRef, useState } from 'react';
import type { RealEstateAsset } from '@/types';
import { eur, eur0, fr } from '@/format';
import { RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import SaveButton from '@/components/SaveButton';
import { monthlyBalance, monthlyLines } from '@/components/realestate/figures';
import { grouped, monthName, toNum } from '@/components/realestate/propertyForm';
import { currentRemaining, loanSchedule } from '@/realEstate';
import { loanPeriods, monthOf, monthsLeft } from '@/loanChange';
import { lastPayment } from '@/loans';
import { lengthText } from '@/prepay';
import { appear } from '@/motion';

const rate = (r: number) => `${fr(r, 2).replace(/,?0+$/, '') || '0'}\u00a0%`;
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${eur(Math.abs(n))}`;
const pill = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover';

/** The property opened on the Immobilier page: its value (changed in place), its loan and what it costs or brings in each month. */
export default function AssetDetail({ a, today, onValue, onEdit, onDelete, onSchedule, onLoanChange, onLoanBack }: {
  a: RealEstateAsset; today: Date; onValue: (v: number) => void; onEdit: (fixCredit: boolean) => void; onDelete: () => void; onSchedule: () => void; onLoanChange: () => void; onLoanBack: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => { if (box.current) appear([box.current]); }, []);
  const [value, setValue] = useState(grouped(a.estimatedValue));
  useEffect(() => setValue(grouped(a.estimatedValue)), [a.estimatedValue]);
  const due = currentRemaining(a, today), running = due > 0;
  const gain = a.purchasePrice > 0 ? a.estimatedValue - a.purchasePrice : null;
  const end = lastPayment(a, today), left = monthsLeft(a, monthOf(today));
  const periods = running ? loanPeriods(a, end, today) : [], total = periods.reduce((s, p) => s + p.months, 0);
  const lines = monthlyLines(a, today), balance = monthlyBalance(a, today);
  const changes = a.pastLoans ?? [];
  const canChange = left !== undefined;
  const typed = toNum(value);
  return (
    <section ref={box} aria-label={`Détail de ${a.name}`} className={`${DASH_FRAME} num grid gap-5 px-5 py-5 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{a.name}</h2>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => onEdit(false)} className={pill}>Modifier</button>
          <RowMenu label={`Plus d’actions pour ${a.name}`} items={[
            ...(running ? [{ label: 'Corriger le capital restant dû', onClick: () => onEdit(true) }] : []),
            ...(changes.length ? [{ label: 'Retirer le dernier changement de prêt', onClick: onLoanBack }] : []),
            { label: 'Supprimer le bien', danger: true, onClick: onDelete },
          ]} />
        </div>
      </div>
      <div className="grid gap-x-7 gap-y-6 md:grid-cols-2">
        <div className="min-w-0">
          <form onSubmit={(e) => { e.preventDefault(); if (typed > 0) onValue(typed); }}>
            <label className="block text-[15px] font-semibold text-ink" htmlFor="valeur-bien">Valeur estimée</label>
            <div className="mt-2 flex items-center gap-2">
              <span className="relative min-w-0 flex-1">
                <input id="valeur-bien" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} title={a.valueDate ? `Estimée le ${dateFr(a.valueDate)}` : undefined} className="input-base w-full pr-8 text-right" />
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€</span>
              </span>
              <SaveButton done="À jour" disabled={!(typed > 0)}>Mettre à jour</SaveButton>
            </div>
          </form>
          {gain !== null && (
            <p className="mt-1.5 text-[13.5px] text-ink-muted" title="Prix d’achat hors frais de notaire">Payé {eur0(a.purchasePrice)}{a.purchaseDate ? ` en ${monthName(a.purchaseDate)}` : ''}{Math.abs(gain) >= 0.5 && <>, soit <b className={`font-semibold ${gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain >= 0 ? '+' : '−'}{eur0(Math.abs(gain))}</b></>}</p>
          )}
          {running && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-ink">Le crédit</h3>
                {canChange && <button type="button" onClick={onLoanChange} className={pill}>Mon prêt change</button>}
              </div>
              {total > 0 ? (
                <>
                  <div className="mt-2.5 flex gap-1">
                    {periods.map((p, i) => (
                      <div key={i} style={{ flexGrow: Math.max(p.months, total * 0.12) }} title={i < changes.length ? `${rate(p.rate)} jusqu’en ${monthName(changes[i].until)}, puis ${changes[i].how === 'rachat' ? 'rachat' : 'renégociation'}${changes[i].fees > 0 ? ` (${eur0(changes[i].fees)} de frais)` : ''}` : `Taux d’aujourd’hui : ${rate(p.rate)}`}
                        className="relative grid h-[34px] basis-0 place-items-center overflow-hidden rounded-[9px] bg-bg-hover">
                        <i className="absolute inset-y-0 left-0 bg-accent-teal/40 transition-[width] duration-500" style={{ width: `${p.done * 100}%` }} />
                        <span className="relative whitespace-nowrap px-1 text-[13.5px] font-semibold text-ink">{rate(p.rate)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[13px] text-ink-muted"><span>{monthName(periods[0].from)}</span>{left && <span>{lengthText(left)} encore</span>}<span>{monthName(end)}</span></div>
                </>
              ) : <p className="mt-2 text-[13.5px] text-ink-muted">Taux {rate(a.loanRate)}</p>}
              <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 text-[13.5px]">
                <span className="text-ink" title={a.creditCheckpoint ? `D’après ton tableau au ${dateFr(a.creditCheckpoint.date)}, puis calculé` : 'Calculé avec ton taux et ta mensualité'}>Reste <b className="font-semibold">{eur0(due)}</b></span>
                {loanSchedule(a) && <button type="button" onClick={onSchedule} className="font-semibold text-brand hover:underline">Échéancier ›</button>}
              </div>
            </div>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-ink">Chaque mois</h3>
          {lines.length === 0 && <p className="mt-2 text-[13.5px] text-ink-muted">Rien à payer ni à recevoir.</p>}
          {lines.map((l) => <div key={l.label} className="flex justify-between gap-3 border-b-[1.5px] border-line py-2 text-sm"><span className="text-ink-muted">{l.label}</span><span className="whitespace-nowrap font-semibold text-ink">{signed(l.value)}</span></div>)}
          {lines.length > 0 && <div className="flex justify-between gap-3 py-2 text-sm font-semibold text-ink"><span>Au total</span><span className={`whitespace-nowrap ${balance > 0 ? 'text-gain' : ''}`}>{signed(balance)}</span></div>}
        </div>
      </div>
    </section>
  );
}
