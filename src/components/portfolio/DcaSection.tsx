import { isOpen } from '@/closeAccount';
import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { AppState, DcaFrequency, DcaSchedule } from '@/types';
import { uid } from '@/format';
import { eur0 } from '@/format';
import { offerUndo } from '@/undo';
import { Modal, DecimalInput } from '@/components/ui';

const card = 'rounded-xl border border-line bg-bg-card';

/** Programmed contributions of the account (or of all accounts): the list, and the window to add one. */
export default function DcaSection({ state, set, schedules, open, onOpen, onClose }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; schedules: DcaSchedule[];
  open: boolean; onOpen: () => void; onClose: () => void;
}) {
  const setShowAddDca = (v: boolean) => (v ? onOpen() : onClose());
  const showAddDca = open;
  const scopeDca = schedules;
  const [dcaForm, setDcaForm] = useState({
    envelopeId: '',
    amount: '',
    frequency: 'monthly' as DcaFrequency,
    dayOfMonth: '1',
  });

  const addDcaSchedule = () => {
    const amount = Number(dcaForm.amount);
    const dayOfMonth = Number(dcaForm.dayOfMonth);
    if (!dcaForm.envelopeId || !amount || amount <= 0) return;
    const schedule: DcaSchedule = {
      id: uid(),
      envelopeId: dcaForm.envelopeId,
      amount,
      frequency: dcaForm.frequency,
      dayOfMonth: Math.min(Math.max(dayOfMonth || 1, 1), 28),
      active: true,
      lastRun: null,
    };
    set((p) => ({ ...p, dcaSchedules: [...p.dcaSchedules, schedule] }));
    setDcaForm({ envelopeId: '', amount: '', frequency: 'monthly', dayOfMonth: '1' });
    setShowAddDca(false);
  };

  const toggleDcaSchedule = (id: string) => {
    set((p) => ({
      ...p,
      dcaSchedules: p.dcaSchedules.map((d) => d.id === id ? { ...d, active: !d.active } : d),
    }));
  };

  const deleteDcaSchedule = (id: string) => {
    offerUndo('Versement programmé supprimé', state);
    set((p) => ({ ...p, dcaSchedules: p.dcaSchedules.filter((d) => d.id !== id) }));
  };


  return (
    <>
      {/* Versements programmés */}
      {scopeDca.length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">Versements programmés</h2>
            <button onClick={() => setShowAddDca(true)} className="text-[13px] font-semibold text-brand hover:underline">+ Ajouter</button>
          </div>
          {scopeDca.map((d, i) => {
            const env = state.brokerEnvelopes.find((e) => e.id === d.envelopeId);
            return (
              <div key={d.id} className={`num flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-2.5 text-sm ${i === 0 ? 'mt-2' : ''}`}>
                <span className="font-medium text-ink">{eur0(d.amount)}</span>
                <span className="text-ink-muted">{d.frequency === 'monthly' ? `le ${d.dayOfMonth} de chaque mois` : 'chaque semaine'} · {env?.name}</span>
                {!d.active && <span className="rounded-full bg-bg-hover px-2 py-0.5 text-[11px] text-ink-muted">en pause</span>}
                <span className="ml-auto flex gap-3 text-[13px] font-semibold">
                  <button onClick={() => toggleDcaSchedule(d.id)} className="text-brand hover:underline">{d.active ? 'Mettre en pause' : 'Reprendre'}</button>
                  <button onClick={() => deleteDcaSchedule(d.id)} className="text-accent-red hover:underline">Supprimer</button>
                </span>
              </div>
            );
          })}
        </section>
      )}

      {/* DCA schedule modal */}
      <Modal side open={showAddDca} onClose={() => setShowAddDca(false)} title="Versement programmé (DCA)" maxWidth="max-w-lg">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label-cap block mb-1.5">Compte cible</span>
            <select value={dcaForm.envelopeId} onChange={(e) => setDcaForm({ ...dcaForm, envelopeId: e.target.value })} className="input-base w-full">
              <option value="">—</option>
              {state.brokerEnvelopes.filter(isOpen).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label-cap block mb-1.5">Montant</span>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-sm pointer-events-none">€</span>
              <DecimalInput value={dcaForm.amount} onChange={(e) => setDcaForm({ ...dcaForm, amount: e.target.value })}
                placeholder="100" className="input-base w-full pl-7" />
            </div>
          </label>
          <label className="block">
            <span className="label-cap block mb-1.5">Fréquence</span>
            <select value={dcaForm.frequency} onChange={(e) => setDcaForm({ ...dcaForm, frequency: e.target.value as DcaFrequency })} className="input-base w-full">
              <option value="monthly">Mensuel</option>
              <option value="weekly">Hebdomadaire</option>
            </select>
          </label>
          {dcaForm.frequency === 'monthly' && (
            <label className="block">
              <span className="label-cap block mb-1.5">Jour du mois</span>
              <select value={dcaForm.dayOfMonth} onChange={(e) => setDcaForm({ ...dcaForm, dayOfMonth: e.target.value })} className="input-base w-full">
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {dcaForm.envelopeId && dcaForm.amount && (
          <div className="mt-3 text-xs text-ink-faint">
            {dcaForm.frequency === 'monthly' ? `Le ${dcaForm.dayOfMonth || 1} de chaque mois` : 'Chaque semaine'}, <span className="font-semibold text-ink">{eur0(Number(dcaForm.amount) || 0)}</span> seront automatiquement déposés sur ce compte.
          </div>
        )}
        <div className="win-foot justify-end mt-4">
          <button onClick={() => setShowAddDca(false)} className="btn-ghost">Annuler</button>
          <button onClick={addDcaSchedule} className="btn-primary"><CalendarClock className="h-4 w-4" /> Planifier</button>
        </div>
      </Modal>

    </>
  );
}
