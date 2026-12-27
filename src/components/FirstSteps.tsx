import { store } from '@/store';
import { useState } from 'react';
import type { AppState } from '@/types';
import type { QuickAction } from '@/components/Sidebar';

export const GUIDE_HIDDEN_KEY = 'noobtrack-guide-hidden';
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;

/** The four first steps, each done as soon as the matching data exists. */
export function firstSteps(state: AppState) {
  const budgetFilled = (state.incomeSources?.length ?? 0) + (state.budgetExpenses?.length ?? 0) + (state.budgetSavings?.length ?? 0) > 0
    || Object.keys(state.budgetMonths ?? {}).length > 0;
  return [
    { id: 'savings', title: 'Ton épargne', sub: 'Livret A, LDDS, LEP… les taux du jour sont déjà remplis.', cta: 'Ajouter un livret', action: 'addSavings' as QuickAction,
      done: state.savingsAccounts.length > 0, doneText: `Fait · ${plural(state.savingsAccounts.length, 'livret')} ajouté${state.savingsAccounts.length > 1 ? 's' : ''}` },
    { id: 'invest', title: 'Tes comptes de placement', sub: 'PEA, CTO, assurance vie : crée le compte puis ajoute tes lignes.', cta: 'Ajouter un compte', action: 'addAccount' as QuickAction,
      done: state.brokerEnvelopes.length > 0, doneText: `Fait · ${plural(state.brokerEnvelopes.length, 'compte')}` },
    { id: 'budget', title: 'Ton budget du mois', sub: 'Revenus, dépenses fixes et épargne prévue. Sert à suivre ton objectif.', cta: 'Faire mon budget', action: 'budget' as QuickAction,
      done: budgetFilled, doneText: 'Fait · budget commencé' },
    { id: 'realestate', title: 'Ton immobilier', sub: 'Facultatif : résidence principale ou locatif, avec le crédit.', cta: 'Ajouter un bien', action: 'addProperty' as QuickAction,
      done: state.realEstateAssets.length > 0, doneText: `Fait · ${plural(state.realEstateAssets.length, 'bien')}` },
  ];
}

/** Nothing entered yet, and the guide in view: the page shows the guide alone, not a row of « 0 € ». */
export const onlyGuide = (state: AppState) => store.getItem(GUIDE_HIDDEN_KEY) !== '1' && firstSteps(state).every((s) => !s.done)
  && !state.valuables?.length && !state.loans?.length && !(state.employeePlans ?? []).some((p) => p.balance > 0);

export default function FirstSteps({ state, onAction, onHide }: { state: AppState; onAction: (a: QuickAction) => void; onHide?: () => void }) {
  const [hidden, setHidden] = useState(() => store.getItem(GUIDE_HIDDEN_KEY) === '1');
  const steps = firstSteps(state);
  const done = steps.filter((s) => s.done).length;
  // The property is optional: alone left, it does not bring the guide back (a home deleted later).
  if (hidden || steps.every((s) => s.done || s.id === 'realestate')) return null;
  const next = steps.find((s) => !s.done);
  return (
    <section className="rounded-xl border border-line bg-bg-card px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">Premiers pas</h2>
        <span className="text-[13px] text-ink-muted">{done ? `${done} sur ${steps.length} faites` : `${steps.length} étapes · environ 10 minutes`}</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded bg-line-soft"><div className="h-1.5 rounded bg-brand transition-all" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <div className="mt-3.5">
        {steps.map((s, i) => (
          <div key={s.id} className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2 border-t border-line py-3.5 sm:grid-cols-[28px_minmax(0,1fr)_auto]">
            <span className={`grid h-[26px] w-[26px] place-items-center rounded-full border text-[13px] font-bold ${s.done ? 'border-gain bg-gain text-white' : 'border-line text-ink-muted'}`} aria-hidden="true">{s.done ? '✓' : i + 1}</span>
            <div>
              <div className={`font-semibold ${s.done ? 'text-ink-muted' : 'text-ink'}`}>{s.title}{s.done && <span className="sr-only"> (fait)</span>}</div>
              <div className="text-[13px] text-ink-muted">{s.done ? s.doneText : s.sub}</div>
            </div>
            {!s.done && (
              <button onClick={() => onAction(s.action)}
                className={`col-start-2 justify-self-start rounded-lg border px-3.5 py-2 text-[13px] font-semibold sm:col-start-auto ${s === next ? 'border-brand bg-brand text-white' : 'border-line text-ink hover:bg-bg-hover'}`}>{s.cta}</button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[12.5px] text-ink-muted">
        Tu peux faire les étapes dans l’ordre que tu veux, ou <button onClick={() => { store.setItem(GUIDE_HIDDEN_KEY, '1'); setHidden(true); onHide?.(); }} className="font-semibold text-brand hover:underline">masquer ce guide</button>.
      </p>
    </section>
  );
}
