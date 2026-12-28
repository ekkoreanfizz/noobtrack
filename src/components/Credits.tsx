import GlideBox from '@/components/GlideBox';
import { useEffect, useRef, useState } from 'react';
import type { AppState, ConsumerLoan } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { loansOf, monthlyIncome, twiceInBudget, type LoanView } from '@/loans';
import { loanSchedule } from '@/realEstate';
import { eur, eur0, fr } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { DASH_FRAME, DashCard, DashTitle } from '@/components/dashboard/DashCard';
import CreditsHero, { monthYear } from '@/components/credits/CreditsHero';
import LoanForm from '@/components/credits/LoanForm';
import PrepayWindow from '@/components/credits/PrepayWindow';
import { canPrepay } from '@/prepay';
import LoanSchedule from '@/components/LoanSchedule';

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="num flex justify-between gap-3 border-b-[1.5px] border-line-soft py-2.5 text-[14px] last:border-0"><span className="text-ink">{label}</span><b className="font-semibold text-ink">{value}</b></div>
);

/** Page « Crédits »: every loan, those of the properties taken from Immobilier and the others typed here. */
export default function Credits({ state, set, go }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; go: (t: TabId) => void }) {
  const today = new Date();
  const month = today.getMonth();
  const { running, over } = loansOf(state, today);
  const [form, setForm] = useState<{ loan: ConsumerLoan | null } | null>(null);
  const [schedule, setSchedule] = useState<LoanView | null>(null);
  const [prepay, setPrepay] = useState<LoanView | null>(null);
  const [undo, setUndo] = useState<{ label: string; loans: ConsumerLoan[] } | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const save = (l: ConsumerLoan) => {
    set((p) => ({ ...p, loans: (p.loans ?? []).some((x) => x.id === l.id) ? p.loans!.map((x) => (x.id === l.id ? l : x)) : [...(p.loans ?? []), l] }));
    setForm(null);
  };
  const remove = (l: ConsumerLoan) => {
    setUndo({ label: `${l.name} supprimé`, loans: state.loans ?? [] });
    set((p) => ({ ...p, loans: (p.loans ?? []).filter((x) => x.id !== l.id) }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setUndo(null), 7000);
  };
  /** Removes the line typed by hand, in the budget type and in the months with their own figures. */
  const dropTwin = (id: string) => set((p) => ({
    ...p, budgetExpenses: p.budgetExpenses.filter((e) => e.id !== id),
    budgetMonths: Object.fromEntries(Object.entries(p.budgetMonths ?? {}).map(([k, m]) => [k, m && { ...m, budgetExpenses: m.budgetExpenses.filter((e) => e.id !== id) }])),
  }));
  /* A single loan takes the whole row: its figures on the left, what is repaid and what can be done on the right. */
  const alone = running.length === 1 && !over.length;
  const card = (l: LoanView, done = false) => {
    const twin = done ? undefined : twiceInBudget(state, l, month);
    return (
      <DashCard key={l.id} label={l.name}>
        <DashTitle title={l.name} right={(
          <span className="flex min-h-8 items-center gap-1.5">
            <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-semibold text-accent-amber">{l.badge}</span>
            {l.own && <RowMenu label={`Plus d’actions pour ${l.name}`} items={[{ label: 'Modifier', onClick: () => setForm({ loan: l.own! }) }, { label: 'Supprimer le crédit', danger: true, onClick: () => remove(l.own!) }]} />}
          </span>
        )} />
        {done ? <p className="mt-3 text-sm text-ink-muted">Remboursé. Tu peux le supprimer.</p> : (
          <div className={alone ? 'grid items-center gap-x-10 lg:grid-cols-2' : ''}>
            <div className="mt-1">
              <Line label="Reste à payer" value={eur0(l.due)} />
              <Line label={l.insurance > 0 ? 'Par mois, assurance comprise' : 'Par mois'} value={eur(l.monthly)} />
              <Line label="Taux" value={`${fr(l.rate, 2).replace(/,?0+$/, '') || '0'}\u00a0%`} />
              {l.end && <Line label="Dernière mensualité" value={monthYear(l.end)} />}
            </div>
            <div className="flex flex-col">
            {l.repaid !== null && <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-line-soft"><div className="h-full rounded-full bg-accent-teal transition-[width] duration-500" style={{ width: `${l.repaid * 100}%` }} /></div>}
            <div className="num mt-2 flex flex-wrap justify-between gap-2 text-[13px] text-ink-muted">
              <span>{[l.repaid !== null && `${fr(l.repaid * 100, 1)}\u00a0% remboursés`, l.property ? 'repris de ta page Immobilier' : 'compté dans ton patrimoine net et dans le Budget'].filter(Boolean).join(' · ')}</span>
              <span className="flex gap-3">
                {loanSchedule(l.terms) && <button type="button" onClick={() => setSchedule(l)} className="font-semibold text-brand hover:underline">Échéancier ›</button>}
                {l.property && <button type="button" onClick={() => go('realestate')} className="font-semibold text-brand hover:underline">Modifier ›</button>}
              </span>
            </div>
            {canPrepay(l) && <button type="button" onClick={() => setPrepay(l)} className="mt-2.5 self-start text-[13px] font-semibold text-brand hover:underline">Rembourser en avance ou placer ? ›</button>}
            {twin && (
              <div className="num mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warn-bg px-3.5 py-2.5 text-[13px] text-ink">
                <span>« {twin.name} » ({eur(twin.amount)}) est aussi dans ton Budget : ce crédit y compte deux fois.</span>
                <button type="button" onClick={() => dropTwin(twin.id)} className="font-semibold text-brand hover:underline">Retirer cette ligne</button>
              </div>
            )}
            </div>
          </div>
        )}
      </DashCard>
    );
  };
  return (
    <div className="mx-auto flex max-w-page flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Crédits</h1>
        <button onClick={() => setForm({ loan: null })} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un crédit</button>
      </div>
      {running.length > 0 ? <CreditsHero loans={running} income={monthlyIncome(state, month)} today={today} /> : (
        <section className={`${DASH_FRAME} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun crédit en cours.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute un crédit auto, travaux ou étudiant : il sera retiré de ton patrimoine et compté dans ton Budget. Le crédit d’un bien se note dans Immobilier et s’affiche ici tout seul.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={() => setForm({ loan: null })} className="btn-primary">+ Ajouter un crédit</button>
            <button onClick={() => go('realestate')} className="btn-ghost">Aller dans Immobilier</button>
          </div>
        </section>
      )}
      <GlideBox order={[...running, ...over].map((l) => l.id).join()} className={`grid grid-cols-1 items-start gap-4 ${alone ? '' : running.length + over.length === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'}`}>{running.map((l) => <div key={l.id} data-glide={l.id} className="grid">{card(l)}</div>)}{over.map((l) => <div key={l.id} data-glide={l.id} className="grid">{card(l, true)}</div>)}</GlideBox>

      {form && <LoanForm loan={form.loan} today={today} onClose={() => setForm(null)} onSave={save} />}
      <Modal side open={!!schedule} onClose={() => setSchedule(null)} title={schedule ? `${schedule.name} · échéancier du crédit` : ''} maxWidth="max-w-2xl">
        {schedule && <LoanSchedule asset={schedule.terms} today={today} inWindow />}
      </Modal>
      <Modal side open={!!prepay} onClose={() => setPrepay(null)} title={prepay ? `Rembourser en avance ou placer ? · ${prepay.name}` : ''} maxWidth="max-w-3xl">
        {prepay && <PrepayWindow loan={prepay} state={state} month={month} />}
      </Modal>
      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { const { loans } = undo; set((p) => ({ ...p, loans })); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
