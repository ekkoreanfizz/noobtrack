import { useRef, useState } from 'react';
import type { RealEstateAsset } from '@/types';
import { eur, eur0, fr, isoLocal, uid } from '@/format';
import { Modal } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import House from '@/components/realestate/House';
import UnitInput from '@/components/realestate/UnitInput';
import { buildAsset, emptyForm, formMonths, KINDS, label, loanError, toNum, type Form } from '@/components/realestate/propertyForm';
import { annuity } from '@/realEstate';
import { useSlideIn } from '@/useGlide';

const TITLES = ['Quel bien ?', 'Le bien', 'Le crédit'];

/** Adding a property in three steps: its kind, the property, its loan. */
export default function AddProperty({ today, onClose, onAdd }: { today: Date; onClose: () => void; onAdd: (a: RealEstateAsset) => void }) {
  const [f, setF] = useState<Form>(emptyForm);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** The value follows the price until it is typed. */
  const [ownValue, setOwnValue] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useSlideIn(box, step);
  const put = (k: keyof Form) => (v: string) => { setError(null); setF((x) => ({ ...x, [k]: v })); };
  const go = (to: number, form = f) => {
    if (to === 2 && !(toNum(form.estimatedValue) > 0)) { setError('Indique le prix d’achat ou la valeur aujourd’hui.'); return; }
    setError(null); setStep(to);
  };
  const months = formMonths(f), monthly = annuity(toNum(f.loanInitialCapital), toNum(f.loanRate), months);
  const paid = toNum(f.loanMonthlyPayment) || monthly;
  const preview = buildAsset('preview', f, today);
  const next = () => {
    if (step < 2) { go(step + 1); return; }
    const wrong = loanError(f);
    if (wrong) { setError(wrong); return; }
    onAdd({ ...buildAsset(uid(), { ...f, name: f.name.trim() || f.kind }, today), valueDate: isoLocal() });
  };
  return (
    <Modal side open onClose={onClose} title="Ajouter un bien" maxWidth="max-w-2xl">
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); next(); }}>
        <div className="flex gap-1.5" role="img" aria-label={`Étape ${step + 1} sur 3`}>
          {TITLES.map((t, i) => <i key={t} className="h-[5px] flex-1 overflow-hidden rounded-full bg-line"><i className="block h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${i <= step ? 1 : 0})` }} /></i>)}
        </div>
        <div ref={box} className="grid min-h-[250px] content-start gap-3.5">
          <h3 className="text-[15px] font-semibold text-ink">{TITLES[step]}</h3>
          {step === 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {KINDS.map((k) => (
                <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => { const form = { ...f, kind: k }; setF(form); go(1, form); }}
                  className={`rounded-2xl border-[1.5px] bg-bg-card p-3.5 text-left transition-[translate,border-color] hover:-translate-y-0.5 hover:border-brand ${f.kind === k ? 'border-brand' : 'border-line'}`}>
                  <House kind={k} share={0.55} className="h-[76px] w-full" /><b className="mt-1 block text-sm font-semibold text-ink">{k}</b>
                </button>
              ))}
            </div>
          )}
          {step === 1 && (
            <div className="grid gap-3 min-[420px]:grid-cols-2">
              <label className="block min-[420px]:col-span-2"><span className={label}>Nom</span><input autoFocus value={f.name} onChange={(e) => put('name')(e.target.value)} placeholder={f.kind} className="input-base w-full" /></label>
              <UnitInput label="Prix d’achat" value={f.purchasePrice} placeholder="hors frais de notaire" onChange={(v) => { setError(null); setF((x) => ({ ...x, purchasePrice: v, ...(ownValue ? {} : { estimatedValue: v }) })); }} />
              <label className="block"><span className={label}>Date d’achat</span><input type="date" value={f.purchaseDate} max={isoLocal()} onChange={(e) => put('purchaseDate')(e.target.value)} className="input-base w-full" /></label>
              <UnitInput label="Valeur aujourd’hui" value={f.estimatedValue} onChange={(v) => { setOwnValue(v.trim() !== ''); put('estimatedValue')(v); }} />
              {f.kind === 'Investissement locatif' && <UnitInput label="Loyer par mois" value={f.monthlyRent} onChange={put('monthlyRent')} />}
              <UnitInput label="Charges par mois" value={f.monthlyCharges} onChange={put('monthlyCharges')} hint="Copro, taxe foncière divisée par 12…" />
            </div>
          )}
          {step === 2 && <>
            <label className="flex cursor-pointer items-center gap-2.5 text-[14.5px] text-ink"><input type="checkbox" checked={f.hasLoan} onChange={(e) => { setError(null); setF({ ...f, hasLoan: e.target.checked }); }} className="h-[18px] w-[18px] accent-brand" />Acheté avec un crédit</label>
            {f.hasLoan && <>
              <div className="grid gap-3 min-[420px]:grid-cols-2">
                <UnitInput autoFocus label="Montant emprunté" value={f.loanInitialCapital} onChange={put('loanInitialCapital')} />
                <UnitInput label="Taux, sans l’assurance" unit="%" value={f.loanRate} onChange={put('loanRate')} />
                <UnitInput label="Durée" unit="ans" value={f.loanDurationYears} onChange={put('loanDurationYears')} />
                <label className="block"><span className={label}>Début du crédit</span><input type="month" value={f.loanStart || f.purchaseDate.slice(0, 7)} max={isoLocal().slice(0, 7)} onChange={(e) => put('loanStart')(e.target.value)} className="input-base w-full" /></label>
                <UnitInput label="Mensualité, sans l’assurance" value={f.loanMonthlyPayment} placeholder={monthly > 0 ? fr(monthly, 2) : ''} onChange={put('loanMonthlyPayment')} hint={monthly > 0 && !f.loanMonthlyPayment ? 'Calculée. Mets celle de ton offre si elle diffère.' : undefined} />
                <UnitInput label="Assurance par mois" value={f.loanMonthlyInsurance} onChange={put('loanMonthlyInsurance')} />
              </div>
              {paid > 0 && (
                <div className={`${DASH_FRAME} num amount-boxes gap-x-8 gap-y-2 px-[18px] py-3.5`}>
                  <div><div className="text-[13px] text-ink-muted">Par mois</div><div className="font-display text-[22px] font-semibold text-ink">{eur(paid + toNum(f.loanMonthlyInsurance))}</div></div>
                  {!loanError(f) && <div><div className="text-[13px] text-ink-muted">Reste à rembourser aujourd’hui</div><div className="font-display text-[22px] font-semibold text-ink">{eur0(preview.remainingCredit)}</div></div>}
                </div>
              )}
            </>}
          </>}
          {error && <p role="alert" className="text-sm text-accent-red">{error}</p>}
        </div>
        <div className="win-foot justify-between">
          <button type="button" onClick={() => (step ? go(step - 1) : onClose())} className="btn-ghost">{step ? 'Retour' : 'Annuler'}</button>
          <button className="btn-primary">{step < 2 ? 'Continuer' : 'Ajouter le bien'}</button>
        </div>
      </form>
    </Modal>
  );
}
