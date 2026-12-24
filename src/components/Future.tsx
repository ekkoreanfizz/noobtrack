import { useState } from 'react';
import type { AppState } from '@/types';
import PageTabs from '@/components/PageTabs';
import Projection from '@/components/Projection';
import { DashCard } from '@/components/dashboard/DashCard';
import RetirementTab from '@/components/future/RetirementTab';
import EstateTab from '@/components/future/EstateTab';
import { wealthTotals } from '@/wealth';
import { plannedMonthly } from '@/retirement';

type Tab = 'retraite' | 'transmission' | 'projection';
const TABS: { id: Tab; label: string }[] = [{ id: 'retraite', label: 'Retraite' }, { id: 'transmission', label: 'Transmission' }, { id: 'projection', label: 'Projection' }];

/** Page « Avenir »: retirement, what would be passed on, and what the savings could become. */
export default function Future({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [tab, setTab] = useState<Tab>('retraite');
  const t = wealthTotals(state);
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <h1 className="font-display text-[22px] font-semibold text-ink">Avenir</h1>
      <PageTabs label="Avenir" tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'retraite' && <RetirementTab state={state} set={set} />}
      {tab === 'transmission' && <EstateTab state={state} set={set} />}
      {tab === 'projection' && <DashCard label="Projection"><Projection startDefault={t.savingsTotal + t.investmentsTotal} monthlyDefault={plannedMonthly(state, new Date().getMonth())} /></DashCard>}
    </div>
  );
}
