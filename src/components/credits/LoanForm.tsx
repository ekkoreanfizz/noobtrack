import { useState } from 'react';
import type { ConsumerLoan, LoanKind } from '@/types';
import { annuity, currentRemaining } from '@/realEstate';
import { eur, fr, uid } from '@/format';
import { Modal } from '@/components/ui';

const KINDS: LoanKind[] = ['Auto', 'Travaux', 'Étudiant', 'Conso', 'Autre'];
const toNum = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0));
const str = (v?: number) => (v ? String(v).replace('.', ',') : '');

/** Add or change a loan that is not on a property: from the contract, or from what is due today. */
export default function LoanForm({ loan, today, onClose, onSave }: { loan: ConsumerLoan | null; today: Date; onClose: () => void; onSave: (l: ConsumerLoan) => void }) {
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const [f, setF] = useState(() => ({
    name: loan?.name ?? '', kind: loan?.kind ?? ('Auto' as LoanKind), due: loan?.creditCheckpoint ? str(+currentRemaining(loan, today).toFixed(2)) : '',
    pay: str(loan?.loanMonthlyPayment), ins: str(loan?.loanMonthlyInsurance), rate: str(loan?.loanRate),
    capital: str(loan?.loanInitialCapital), months: str(loan?.loanDurationMonths), start: loan?.loanStart ?? '',
  }));
  const [error, setError] = useState<string | null>(null);
  const up = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setError(null); };
  const build = (): ConsumerLoan => {
    const capital = toNum(f.capital), months = Math.round(toNum(f.months)), rate = toNum(f.rate);
    const l: ConsumerLoan = {
      id: loan?.id ?? uid(), name: f.name.trim(), kind: f.kind, loanInitialCapital: capital, loanRate: rate, loanDurationMonths: months,
      loanMonthlyPayment: toNum(f.pay) || +annuity(capital, rate, months).toFixed(2), loanMonthlyInsurance: toNum(f.ins), remainingCredit: 0,
      ...(f.start ? { loanStart: f.start } : {}), ...(toNum(f.due) > 0 ? { creditCheckpoint: { date: firstOfMonth, value: toNum(f.due) } } : {}),
    };
    return { ...l, remainingCredit: currentRemaining(l, today) };
  };
  const l = build();
  const known = toNum(f.capital) > 0 && toNum(f.months) > 0 && !!f.start;
  const save = () => {
    if (!l.name) return setError('Donne un nom au crédit.');
    if (!(toNum(f.due) > 0) && !known) return setError('Indique le reste à payer, ou bien le montant emprunté, la durée et le premier mois.');
    if (!(l.loanMonthlyPayment > 0)) return setError('Indique la mensualité.');
    if (l.remainingCredit > 0 && l.loanMonthlyPayment <= (l.remainingCredit * l.loanRate) / 1200) return setError('La mensualité ne couvre pas les intérêts : vérifie la mensualité et le taux.');
    onSave(l);
  };
  const lbl = 'mb-1.5 block text-[12.5px] text-ink-muted';
  const field = (k: 'due' | 'pay' | 'ins' | 'rate' | 'capital' | 'months', label: string, ph = '') => (
    <label className="block"><span className={lbl}>{label}</span><input inputMode="decimal" value={f[k]} placeholder={ph} onChange={(e) => up({ [k]: e.target.value })} className="input-base num w-full text-right" /></label>
  );
  const suggested = annuity(toNum(f.capital), toNum(f.rate), toNum(f.months));
  return (
    <Modal open onClose={onClose} title={loan ? 'Modifier le crédit' : 'Ajouter un crédit'} maxWidth="max-w-xl">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block"><span className={lbl}>Nom</span><input value={f.name} onChange={(e) => up({ name: e.target.value })} placeholder="Ex. Crédit auto" className="input-base w-full" /></label>
          <label className="block"><span className={lbl}>Type</span><select value={f.kind} onChange={(e) => up({ kind: e.target.value as LoanKind })} className="input-base w-full">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          {field('due', 'Reste à payer aujourd’hui (€)', 'capital restant dû')}
          {field('pay', 'Mensualité hors assurance (€)', suggested > 0 ? fr(suggested, 2) : '')}
          {field('rate', 'Taux (%)', 'ex. 4,9')}
          {field('ins', 'Assurance par mois (€)')}
        </div>
        <div className="border-t border-line pt-3.5">
          <h3 className="text-sm font-semibold text-ink">Au départ</h3>
          <p className="mt-0.5 text-xs text-ink-muted">Facultatif si tu as mis le reste à payer. Sert à montrer ce que tu as déjà remboursé.</p>
          <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {field('capital', 'Montant emprunté (€)')}
            {field('months', 'Durée (mois)', 'ex. 60')}
            <label className="block"><span className={lbl}>Mois de début</span><input type="month" value={f.start} onChange={(e) => up({ start: e.target.value })} className="input-base w-full" /></label>
          </div>
        </div>
        {l.remainingCredit > 0 && <p className="num rounded-lg bg-bg-base px-3.5 py-2.5 text-[13px] text-ink">Reste à payer ce mois-ci : <b>{eur(l.remainingCredit)}</b>. Il baissera tout seul chaque mois.</p>}
        <p className="text-xs text-ink-muted">Pour l’achat d’un bien, ajoute plutôt le crédit dans la page Immobilier : il apparaîtra ici.</p>
        {error && <p role="alert" className="text-sm text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button onClick={onClose} className="btn-ghost">Annuler</button>
          <button onClick={save} className="btn-primary">{loan ? 'Enregistrer' : 'Ajouter le crédit'}</button>
        </div>
      </div>
    </Modal>
  );
}
