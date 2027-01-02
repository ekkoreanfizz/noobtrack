import type { ReactNode } from 'react';
import type { TabId } from '@/components/Sidebar';
import PageTabs from '@/components/PageTabs';

export type MarketTab = Extract<TabId, 'market' | 'marketWeek' | 'agenda'>;
const TABS: { id: MarketTab; label: string }[] = [{ id: 'market', label: 'Jour' }, { id: 'marketWeek', label: 'Semaine' }, { id: 'agenda', label: 'Agenda' }];

/** Top of « Marché »: its title, what the tab shows, and the three tabs. */
export default function MarketHead({ tab, sub, go, right }: { tab: MarketTab; sub: string; go?: (t: TabId) => void; right?: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] font-semibold text-ink">Marché</h1>
          <p className="text-[13px] text-ink-muted">{sub}</p>
        </div>
        {right}
      </div>
      <PageTabs label="Marché" tabs={TABS} value={tab} onChange={(t) => go?.(t)} />
    </>
  );
}
