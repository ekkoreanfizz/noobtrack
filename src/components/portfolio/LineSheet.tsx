import { useEffect, useMemo, useState } from 'react';
import type { AppState, OrderSide } from '@/types';
import type { ComputedPosition } from '@/positions';
import { fetchDividendHistory, lineDividends, plainLine, type DivResults } from '@/dividendStats';
import { isContractKind } from '@/contracts';
import type { SheetList } from '@/components/analysis/SheetNav';
import LineSheetModal from '@/components/analysis/LineSheetModal';

/**
 * The sheet of a line opened from Investissements: « Cours et risque » first (as in Analyse des titres),
 * its dividend when the line has one, and Acheter / Vendre at hand.
 */
export default function LineSheet({ state, set, position, accountName, list, onClose, onOrder }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; position: ComputedPosition; accountName: string; list?: SheetList;
  onClose: () => void; onOrder: (side: OrderSide) => void;
}) {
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
      <button type="button" onClick={() => onOrder('buy')} className="btn bg-[#FBF8F1] px-3 py-1.5 text-[13px] font-semibold text-[#4A3021] hover:bg-white">Acheter</button>
      <button type="button" onClick={() => onOrder('sell')} className="btn border border-white/50 bg-transparent px-3 py-1.5 text-[13px] font-medium text-white hover:bg-white/15">Vendre</button>
    </div>
  );
  return <LineSheetModal line={line} dividend={withDiv} state={state} set={set} accountName={accountName} actions={actions} list={list} onClose={onClose} />;
}
