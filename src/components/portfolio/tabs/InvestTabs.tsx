import { isOpen } from '@/closeAccount';
import { useMemo, useState } from 'react';
import type { AppState } from '@/types';
import type { ComputedPosition } from '@/positions';
import { isContractKind } from '@/contracts';
import type { DividendTarget } from '@/components/Dividends';
import ScopePills, { onlyAccounts } from '@/components/portfolio/tabs/ScopePills';
import PerformanceTab from '@/components/portfolio/tabs/PerformanceTab';
import RiskTab from '@/components/portfolio/tabs/RiskTab';
import DividendsTab from '@/components/portfolio/tabs/DividendsTab';

export type InvestTab = 'comptes' | 'performance' | 'risque' | 'dividendes';
export const INVEST_TABS: { id: InvestTab; label: string }[] = [
  { id: 'comptes', label: 'Mes comptes' }, { id: 'performance', label: 'Performance' }, { id: 'risque', label: 'Mon risque' }, { id: 'dividendes', label: 'Dividendes' },
];

/** The tabs of Investissements that cut across the accounts, for all of them or one. */
export default function InvestTabs({ tab, state, set, onOpenLine, onAddDividend, onImport, onTab }: {
  tab: Exclude<InvestTab, 'comptes'>; state: AppState; set: (fn: (p: AppState) => AppState) => void;
  onOpenLine: (p: ComputedPosition) => void; onAddDividend: (t: DividendTarget) => void; onImport: (envelopeId: string) => void; onTab: (t: InvestTab) => void;
}) {
  const [asked, setAsked] = useState('all');
  // Assurance vie and PER reinvest their dividends themselves: nothing to show for them there.
  const envs = tab === 'dividendes' ? state.brokerEnvelopes.filter((e) => !isContractKind(e.kind)) : state.brokerEnvelopes;
  const scope = envs.some((e) => e.id === asked) ? asked : 'all';
  const ids = envs.filter((e) => scope === 'all' || e.id === scope).map((e) => e.id).join('|');
  const scoped = useMemo(() => onlyAccounts(state, new Set(ids.split('|'))), [state, ids]);
  return (
    <>
      <ScopePills envs={envs.filter(isOpen)} value={scope} onChange={setAsked} />
      {tab === 'performance' && <PerformanceTab key={scope} state={scoped} onImport={onImport} onDividends={() => onTab('dividendes')} onOpenLine={onOpenLine} />}
      {tab === 'risque' && <RiskTab key={scope} state={scoped} onOpenLine={onOpenLine} />}
      {tab === 'dividendes' && <DividendsTab key={scope} state={scoped} set={set} onOpenLine={onOpenLine} onAdd={onAddDividend} />}
    </>
  );
}
