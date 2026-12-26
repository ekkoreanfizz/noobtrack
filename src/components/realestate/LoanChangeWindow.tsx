import { useMemo, useState } from 'react';
import type { RealEstateAsset } from '@/types';
import { eur0 } from '@/format';
import { Modal } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import UnitInput from '@/components/realestate/UnitInput';
import { grouped, label, monthName, numStr, toNum } from '@/components/realestate/propertyForm';
import { compareLoans, dueIn, firstChange, maxPenalty, monthOf, monthsLeft, type LoanChange } from '@/loanChange';
import { lengthText } from '@/prepay';

const HOWS = [['rachat', 'Rachat', 'Une autre banque reprend le prêt'], ['renego', 'Renégociation', 'Ma banque change le taux ou la durée']] as const;

/** « Mon prêt change »: the new terms are typed, what they gain or cost is shown before anything is saved. */
export default function LoanChangeWindow({ a, today, onClose, onSave }: { a: RealEstateAsset; today: Date; onClose: () => void; onSave: (c: LoanChange) => void }) {
  const now = monthOf(today), first = firstChange(a, now);
  const [how, setHow] = useState<LoanChange['how']>('rachat');
  const [month, setMonth] = useState(now);
  const at = month >= first && month <= now ? month : now;
  const due = dueIn(a, at);
  const [f, setF] = useState({ rate: '', insurance: numStr(a.loanMonthlyInsurance), guarantee: '', file: '', amendment: '' });
  // Filled in from the loan until something else is typed.
  const [months, setMonths] = useState<string | null>(null);
  const [penalty, setPenalty] = useState<string | null>(null);
  const [inLoan, setInLoan] = useState(false);
  const put = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const lengthTyped = months ?? String(monthsLeft(a, at) ?? ''), penaltyTyped = penalty ?? grouped(Math.round(maxPenalty(due, a.loanRate || 0)));
  const fees = how === 'rachat' ? toNum(penaltyTyped) + toNum(f.guarantee) + toNum(f.file) : toNum(f.amendment);
  const change = useMemo<LoanChange>(() => ({ how, month: at, rate: toNum(f.rate), months: Math.min(480, Math.round(toNum(lengthTyped))), insurance: toNum(f.insurance), fees, feesInLoan: inLoan && fees > 0 }), [how, at, f.rate, lengthTyped, f.insurance, fees, inLoan]);
  const ready = f.rate.trim() !== '' && change.months > 0 && change.rate < 25;
  const c = useMemo(() => (ready ? compareLoans(a, change) : null), [a, change, ready]);
  const top = c ? Math.max(c.costBefore, c.costAfter, 1) : 1;
  const bar = (v: number, own: boolean) => <div className={`h-[26px] rounded-[7px] transition-[width] duration-300 ${own ? 'bg-accent-teal' : 'bg-line-strong'}`} style={{ width: `${Math.max(1, (v / top) * 100)}%` }} />;

  return (
    <Modal open onClose={onClose} title={`Mon prêt change · ${a.name}`} maxWidth="max-w-[860px]">
      <form className="num grid gap-5" onSubmit={(e) => { e.preventDefault(); if (c) onSave(change); }}>
        <div role="radiogroup" aria-label="Ce qui change" className="grid gap-2.5 sm:grid-cols-2">
          {HOWS.map(([k, name, sub]) => (
            <button key={k} type="button" role="radio" aria-checked={how === k} onClick={() => setHow(k)} className={`rounded-2xl border-[1.5px] bg-bg-card p-3.5 text-left transition-colors ${how === k ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-brand'}`}>
              <b className="block font-semibold text-ink">{name}</b><span className="text-[13.5px] text-ink-muted">{sub}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="grid content-start gap-3 min-[420px]:grid-cols-2">
            <UnitInput autoFocus label="Nouveau taux" unit="%" value={f.rate} onChange={put('rate')} />
            <UnitInput label="Durée restante" unit="mois" value={lengthTyped} onChange={setMonths} hint={change.months > 0 ? lengthText(change.months) : undefined} />
            <UnitInput label="Assurance par mois" value={f.insurance} onChange={put('insurance')} placeholder="0" />
            <label className="block min-w-0"><span className={label}>À partir de</span>
              <input type="month" value={month} min={first} max={now} onChange={(e) => setMonth(e.target.value)} className="input-base w-full" title="Mois où le nouveau prêt remplace l’ancien" /></label>
            {how === 'rachat' ? <>
              <UnitInput label="Pénalités de départ" value={penaltyTyped} onChange={setPenalty} />
              <UnitInput label="Garantie" value={f.guarantee} onChange={put('guarantee')} placeholder="0" />
              <UnitInput label="Frais de dossier" value={f.file} onChange={put('file')} placeholder="0" />
            </> : <UnitInput label="Frais d’avenant" value={f.amendment} onChange={put('amendment')} placeholder="0" />}
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink min-[420px]:col-span-2">
              <input type="checkbox" checked={inLoan} onChange={(e) => setInLoan(e.target.checked)} className="h-[18px] w-[18px] accent-brand" />Ajouter les frais au prêt</label>
            {how === 'rachat' && penalty === null && <p className="text-[13px] text-ink-muted min-[420px]:col-span-2">Pénalités : le maximum légal, à remplacer par le montant de ton contrat.</p>}
          </div>
          <div className={`${DASH_FRAME} grid content-start gap-1 p-[18px]`} aria-live="polite">
            {!c ? <p className="text-sm text-ink-muted">{ready ? 'Ce prêt ne peut pas être calculé : vérifie le taux et la durée.' : 'Indique le nouveau taux et la durée pour voir ce que tu gagnes.'}</p> : <>
              <span className="text-[13.5px] text-ink-muted">{c.gain >= 0 ? 'Tu gagnes' : 'Tu perds'}, frais compris</span>
              <div className={`font-display text-[34px] font-semibold leading-tight ${c.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{eur0(Math.abs(c.gain))}</div>
              <p className="mb-2.5 text-[13.5px] text-ink-muted">{c.wonBack === null ? (fees > 0 ? 'Les frais ne sont jamais rattrapés.' : 'Ce prêt coûte plus cher.') : c.wonBack === 0 ? 'Gagnant dès le premier mois.' : `${fees > 0 ? `Frais de ${eur0(fees)} rattrapés` : 'Gagnant'} en ${lengthText(c.wonBack)}.`}</p>
              <div className="flex justify-between gap-3 border-b-[1.5px] border-line py-2 text-sm"><span className="text-ink-muted">Mensualité</span><b className="whitespace-nowrap font-semibold text-ink">{eur0(c.before)} → {eur0(c.after)}</b></div>
              <div className="pt-2 text-sm text-ink-muted">Coût restant du crédit</div>
              <div className="text-[13.5px] text-ink">Aujourd’hui, {eur0(c.costBefore)}</div>{bar(c.costBefore, false)}
              <div className="mt-1 text-[13.5px] text-ink">Après, {eur0(c.costAfter)}</div>{bar(c.costAfter, true)}
              <p className="mt-2 text-[13px] text-ink-muted">Intérêts, assurance et frais, sur {eur0(c.due)} restant dus en {monthName(at)}.</p>
            </>}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Annuler</button>
          <button disabled={!c} className="btn-primary disabled:opacity-40">Enregistrer ce prêt</button>
        </div>
      </form>
    </Modal>
  );
}
