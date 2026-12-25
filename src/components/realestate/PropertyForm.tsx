import { useState } from 'react';
import type { RealEstateAsset, RealEstateKind } from '@/types';
import { eur, fr, isoLocal } from '@/format';
import { Modal } from '@/components/ui';
import UnitInput from '@/components/realestate/UnitInput';
import { buildAsset, firstOfMonth, formMonths, KINDS, label, loanError, monthName, numStr, toForm, toNum, type Form } from '@/components/realestate/propertyForm';
import { annuity, currentRemaining } from '@/realEstate';

/** Changing a property already there, its loan included; `fixCredit`: opened on the correction of the capital still due. */
export default function PropertyForm({ asset, fixCredit, today, onClose, onSave }: { asset: RealEstateAsset; fixCredit: boolean; today: Date; onClose: () => void; onSave: (a: RealEstateAsset) => void }) {
  const first = firstOfMonth(today);
  const [f, setForm] = useState<Form>(() => {
    const x = toForm(asset);
    return fixCredit ? { ...x, hasLoan: true, fix: true, fixValue: x.fixValue || numStr(+currentRemaining(asset, today).toFixed(2)), fixDate: x.fixDate || first } : x;
  });
  const [error, setError] = useState<string | null>(null);
  const put = (patch: Partial<Form>) => { setError(null); setForm((x) => ({ ...x, ...patch })); };
  const num = (k: keyof Form, name: string, unit?: string, placeholder?: string, hint?: string) => <UnitInput label={name} unit={unit} value={f[k] as string} placeholder={placeholder} hint={hint} onChange={(v) => put({ [k]: v })} />;
  const monthly = annuity(toNum(f.loanInitialCapital), toNum(f.loanRate), formMonths(f));
  const preview = buildAsset('preview', f, today, asset);
  const changed = asset.pastLoans?.at(-1);
  const save = () => {
    const wrong = !f.name.trim() ? 'Donne un nom au bien.' : !(toNum(f.estimatedValue) > 0) ? 'Indique la valeur estimée du bien.' : loanError(f);
    if (wrong) { setError(wrong); return; }
    const a = buildAsset(asset.id, f, today, asset);
    onSave({ ...a, valueDate: a.estimatedValue !== asset.estimatedValue ? isoLocal() : asset.valueDate });
  };
  return (
    <Modal open onClose={onClose} title="Modifier le bien" maxWidth="max-w-2xl">
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block"><span className={label}>Nom</span><input value={f.name} onChange={(e) => put({ name: e.target.value })} className="input-base w-full" /></label>
          <label className="block"><span className={label}>Type</span>
            <select value={f.kind} onChange={(e) => put({ kind: e.target.value as RealEstateKind })} className="input-base w-full">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          {num('purchasePrice', 'Prix d’achat', '€', 'hors frais de notaire')}
          <label className="block"><span className={label}>Date d’achat</span>
            <input type="date" value={f.purchaseDate} max={isoLocal()} onChange={(e) => put({ purchaseDate: e.target.value })} className="input-base w-full" /></label>
          {num('estimatedValue', 'Valeur aujourd’hui')}
          {f.kind === 'Investissement locatif' && num('monthlyRent', 'Loyer par mois')}
          {num('monthlyCharges', 'Charges par mois', '€', '', 'Copro, taxe foncière divisée par 12…')}
        </div>
        <div className="border-t-[1.5px] border-line pt-4">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={f.hasLoan} onChange={(e) => put({ hasLoan: e.target.checked })} className="h-4 w-4 accent-brand" /><span className="text-sm font-semibold text-ink">Acheté avec un crédit</span></label>
          {f.hasLoan && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {changed && <p className="text-[13px] text-ink-muted sm:col-span-2">Ton prêt depuis {changed.how === 'rachat' ? 'le rachat' : 'la renégociation'} de {monthName(changed.until)}. Pour revenir au prêt d’avant : menu ⋯, « Retirer le dernier changement de prêt ».</p>}
              {num('loanInitialCapital', changed ? 'Capital à cette date' : 'Montant emprunté')}
              {num('loanRate', 'Taux, sans l’assurance', '%')}
              {num('loanDurationYears', 'Durée', 'ans')}
              <label className="block"><span className={label}>Début du crédit</span>
                <input type="month" disabled={!!changed} value={f.loanStart || f.purchaseDate.slice(0, 7)} onChange={(e) => put({ loanStart: e.target.value })} className="input-base w-full disabled:opacity-60" /></label>
              {num('loanMonthlyPayment', 'Mensualité, sans l’assurance', '€', monthly > 0 ? fr(monthly, 2) : '', monthly > 0 && !f.loanMonthlyPayment ? `Calculée : ${eur(monthly)}. Mets celle de ton offre si elle diffère.` : undefined)}
              {num('loanMonthlyInsurance', 'Assurance par mois')}
              <div className="rounded-lg bg-bg-base p-3.5 sm:col-span-2">
                <div className="num flex flex-wrap items-baseline justify-between gap-x-3"><span className="text-[13px] text-ink-muted">Capital restant dû au 1ᵉʳ {monthName(first)}</span><span className="font-semibold text-ink">{eur(preview.remainingCredit)}</span></div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] text-ink">
                  <input type="checkbox" checked={f.fix} onChange={(e) => put({ fix: e.target.checked, fixDate: f.fixDate || first, fixValue: f.fixValue || numStr(+preview.remainingCredit.toFixed(2)) })} className="h-4 w-4 accent-brand" />Corriger avec mon tableau d’amortissement</label>
                {f.fix && (
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    {num('fixValue', 'Capital restant dû')}
                    <label className="block"><span className={label}>À la date du</span><input type="date" value={f.fixDate} min={changed ? `${changed.until}-01` : undefined} onChange={(e) => put({ fixDate: e.target.value })} className="input-base w-full" /></label>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {error && <p role="alert" className="text-sm text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2 border-t-[1.5px] border-line pt-4">
          <button type="button" onClick={onClose} className="btn-ghost">Annuler</button>
          <button className="btn-primary">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}
