import type { Dispatch, SetStateAction } from 'react';
import type { EmployeeMoveKind, EmployeePlan, EmployeePlanKind } from '@/types';
import { eur } from '@/format';
import { Modal } from '@/components/ui';
import { MOVE_LABELS, PLAN_KINDS } from '@/employee';

export type PlanForm = { id: string | null; name: string; kind: EmployeePlanKind; manager: string; balance: string; available: string; balanceDate: string; yearlyFee: string };
export type MoveForm = { planId: string; kind: EmployeeMoveKind; amount: string; date: string; available: string; fundId?: string };
const IN_KINDS: EmployeeMoveKind[] = ['versement', 'abondement', 'interessement', 'participation'];
const lbl = 'mb-2 block text-[12.5px] text-ink-muted';

/** Windows of the Épargne salariale page: add or edit a plan, note a move or a statement, delete a plan. */
export default function PlanModals({ plans, todayIso, error, planForm, setPlanForm, savePlan, moveForm, setMoveForm, saveMove, moveRetirement, toDelete, setToDelete, confirmDelete }: {
  plans: EmployeePlan[]; todayIso: string; error: string | null;
  planForm: PlanForm | null; setPlanForm: Dispatch<SetStateAction<PlanForm | null>>; savePlan: () => void;
  moveForm: MoveForm | null; setMoveForm: Dispatch<SetStateAction<MoveForm | null>>; saveMove: () => void; moveRetirement: boolean;
  toDelete: EmployeePlan | null; setToDelete: (p: EmployeePlan | null) => void; confirmDelete: (p: EmployeePlan) => void;
}) {
  const moveFunds = moveForm ? plans.find((p) => p.id === moveForm.planId)?.funds : undefined;
  const byFunds = !!plans.find((p) => p.id === planForm?.id)?.funds?.length;
  return (
    <>
      {/* Plan */}
      <Modal side open={!!planForm} onClose={() => setPlanForm(null)} title={planForm?.id ? 'Modifier le plan' : 'Ajouter un plan'} maxWidth="max-w-md">
        {planForm && (
          <div className="flex flex-col gap-4">
            <label className="block"><span className={lbl}>Type</span>
              <select value={planForm.kind} onChange={(e) => setPlanForm({ ...planForm, kind: e.target.value as EmployeePlanKind })} className="input-base w-full">
                {PLAN_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <span className="mt-1 block text-xs text-ink-muted">En général {PLAN_KINDS.find((k) => k.id === planForm.kind)?.locked}.</span></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>Nom</span><input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder={planForm.kind} className="input-base w-full" /></label>
              <label className="block"><span className={lbl}>Gestionnaire</span><input value={planForm.manager} onChange={(e) => setPlanForm({ ...planForm, manager: e.target.value })} placeholder="Amundi, Natixis…" className="input-base w-full" /></label>
              <label className="block"><span className={lbl}>Solde du relevé (€)</span><input inputMode="decimal" disabled={byFunds} title={byFunds ? 'C’est le total de tes fonds : change-le avec « Mettre à jour les fonds »' : undefined} value={planForm.balance} onChange={(e) => setPlanForm({ ...planForm, balance: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
              <label className="block"><span className={lbl}>Au</span><input type="date" value={planForm.balanceDate} max={todayIso} onChange={(e) => setPlanForm({ ...planForm, balanceDate: e.target.value })} className="input-base w-full" /></label>
              <label className="col-span-2 block"><span className={lbl}>Dont disponible (€)</span><input inputMode="decimal" value={planForm.available} onChange={(e) => setPlanForm({ ...planForm, available: e.target.value })} placeholder="d’après ton relevé" className="input-base num w-full text-right" /></label>
              <label className="col-span-2 block"><span className={lbl}>Frais de tenue de compte par an (€)</span><input inputMode="decimal" value={planForm.yearlyFee} onChange={(e) => setPlanForm({ ...planForm, yearlyFee: e.target.value })} placeholder="0" className="input-base num w-full text-right" />
                <span className="mt-1 block text-xs text-ink-muted">Laisse vide si ton entreprise les paie, en général tant que tu y travailles. Après ton départ, ils peuvent être prélevés sur ton plan.</span></label>
            </div>
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="win-foot justify-end"><button onClick={() => setPlanForm(null)} className="btn-ghost">Annuler</button><button onClick={savePlan} className="btn-primary">{planForm.id ? 'Enregistrer' : 'Ajouter le plan'}</button></div>
          </div>
        )}
      </Modal>

      {/* Mouvement */}
      <Modal side open={!!moveForm} onClose={() => setMoveForm(null)} title={moveForm?.kind === 'releve' ? 'Mettre à jour le solde' : 'Ajouter un mouvement'} maxWidth="max-w-md">
        {moveForm && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3">
              <label className="block"><span className={lbl}>Plan</span>
                <select value={moveForm.planId} onChange={(e) => setMoveForm({ ...moveForm, planId: e.target.value, fundId: plans.find((p) => p.id === e.target.value)?.funds?.[0]?.id })} className="input-base w-full">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <label className="block"><span className={lbl}>Date</span><input type="date" value={moveForm.date} max={todayIso} onChange={(e) => setMoveForm({ ...moveForm, date: e.target.value })} className="input-base w-full" /></label>
            </div>
            {moveForm.kind !== 'releve' && (
              <label className="block"><span className={lbl}>Type</span>
                <select value={moveForm.kind} onChange={(e) => {
                  // The yearly fee noted on the plan is offered, and taken away again with another type.
                  const kind = e.target.value as EmployeeMoveKind, fee = String(plans.find((p) => p.id === moveForm.planId)?.yearlyFee ?? '').replace('.', ',');
                  setMoveForm({ ...moveForm, kind, amount: kind === 'frais' ? moveForm.amount || fee : moveForm.kind === 'frais' && moveForm.amount === fee ? '' : moveForm.amount });
                }} className="input-base w-full">
                  {[...IN_KINDS, 'retrait' as const, 'frais' as const].map((k) => <option key={k} value={k}>{k === 'versement' ? 'Ton versement volontaire' : MOVE_LABELS[k]}</option>)}
                </select></label>
            )}
            {moveForm.kind !== 'releve' && !!moveFunds?.length && (
              <label className="block"><span className={lbl}>Fonds</span>
                <select value={moveForm.fundId} onChange={(e) => setMoveForm({ ...moveForm, fundId: e.target.value })} className="input-base w-full">
                  {moveFunds.map((f) => <option key={f.id} value={f.id}>{f.name} ({eur(f.unitValue)} la part)</option>)}
                </select>
                <span className="mt-1 block text-xs text-ink-muted">Les parts du fonds sont calculées à la valeur de la part que tu as notée.</span></label>
            )}
            <label className="block"><span className={lbl}>{moveForm.kind === 'releve' ? 'Nouveau solde (€)' : 'Montant (€)'}</span>
              <input inputMode="decimal" autoFocus value={moveForm.amount} onChange={(e) => setMoveForm({ ...moveForm, amount: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveMove(); }} placeholder="0" aria-label={moveForm.kind === 'releve' ? 'Nouveau solde' : 'Montant'} className="input-base num w-full text-right" /></label>
            {moveForm.kind === 'releve' && (
              <label className="block"><span className={lbl}>Dont disponible (€)</span><input inputMode="decimal" value={moveForm.available} onChange={(e) => setMoveForm({ ...moveForm, available: e.target.value })} placeholder="d’après ton relevé" aria-label="Dont disponible" className="input-base num w-full text-right" /></label>
            )}
            {moveForm.kind === 'versement' && moveRetirement && plans.find((x) => x.id === moveForm.planId)?.kind !== 'PERCO' && <p className="text-xs text-ink-muted">Ce versement est repris dans Fiscalité, avec le plafond PER.</p>}
            {moveForm.kind === 'releve' && <p className="text-xs text-ink-muted">Le solde de ton relevé inclut les gains ou pertes des fonds : c’est lui qui fait foi.</p>}
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="win-foot justify-end"><button onClick={() => setMoveForm(null)} className="btn-ghost">Annuler</button><button onClick={saveMove} className="btn-primary">Enregistrer</button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer le plan" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » ({eur(toDelete.balance)}) et ses mouvements ?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => { const p = toDelete; setToDelete(null); confirmDelete(p); }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

    </>
  );
}
