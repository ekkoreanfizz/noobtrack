import { useState } from 'react';
import type { AppState } from '@/types';
import PageTabs from '@/components/PageTabs';
import Projection from '@/components/Projection';
import { DashCard } from '@/components/dashboard/DashCard';
import RetirementTab from '@/components/future/RetirementTab';
import EstateTab from '@/components/future/EstateTab';

type Tab = 'retraite' | 'transmission';
const TABS: { id: Tab; label: string }[] = [{ id: 'retraite', label: 'Retraite' }, { id: 'transmission', label: 'Transmission' }];

/** Page « Avenir »: retirement (with what the savings could become) and what would be passed on. */
export default function Future({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [tab, setTab] = useState<Tab>('retraite');
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <h1 className="font-display text-[22px] font-semibold text-ink">Avenir</h1>
      <PageTabs label="Avenir" tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'retraite' && <RetirementTab state={state} set={set} curve={<DashCard label="Ton épargne année par année"><Projection state={state} set={set} title="Ton épargne année par année" /></DashCard>} />}
      {tab === 'transmission' && <EstateTab state={state} set={set} />}
    </div>
  );
}
