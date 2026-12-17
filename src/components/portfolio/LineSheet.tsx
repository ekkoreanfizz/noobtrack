import { useEffect, useMemo, useState } from 'react';
import type { AppState, OrderSide } from '@/types';
import type { ComputedPosition } from '@/positions';
import { fetchDividendHistory, lineDividends, plainLine, type DivResults } from '@/dividendStats';
import { isContractKind } from '@/contracts';
import RiskSheet from '@/components/analysis/RiskSheet';
import DividendSheet from '@/components/analysis/DividendSheet';
import SheetTabs, { type SheetTab } from '@/components/analysis/SheetTabs';

/**
 * The sheet of a line opened from Investissements: « Cours et risque » first (as in Analyse des titres),
 * its dividend when the line has one, and Acheter / Vendre at hand.
 */
export default function LineSheet({ state, set, position, accountName, onClose, onOrder }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; position: ComputedPosition; accountName: string;
  onClose: () => void; onOrder: (side: OrderSide) => void;
}) {
  const [tab, setTab] = useState<SheetTab>('risque');
  const [results, setResults] = useState<DivResults | null>(null);
  const env = state.brokerEnvelopes.find((e) => e.id === position.envelopeId);
  const contract = !!env && isContractKind(env.kind);
  useEffect(() => {
    if (contract) return;
    let live = true;
    fetchDividendHistory(state).then((r) => live && setResults(r)).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract]);
  const key = `${position.envelopeId}|${position.ticker}`;
  const withDiv = useMemo(() => (results ? lineDividends(state, results).find((l) => l.key === key) ?? null : null), [state, results, key]);
  const line = useMemo(() => withDiv ?? plainLine(state, position), [withDiv, state, position]);
  const actions = (
    <div className="flex gap-2">
      <button type="button" onClick={() => onOrder('buy')} className="btn-primary px-3 py-1.5 text-[13px]">Acheter</button>
      <button type="button" onClick={() => onOrder('sell')} className="btn border border-line bg-bg-card px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover">Vendre</button>
    </div>
  );
  if (tab === 'dividende' && withDiv) {
    return <DividendSheet line={withDiv} accountName={accountName} onClose={onClose} set={set} tabs={<SheetTabs tab={tab} onTab={setTab} />} actions={actions} />;
  }
  return <RiskSheet line={line} state={state} set={set} accountName={accountName} onTab={setTab} onClose={onClose} actions={actions} noDividend={!withDiv} />;
}
