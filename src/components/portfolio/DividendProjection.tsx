import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { fetchDividendHistory, lineDividends, type DivResults } from '@/dividendStats';
import { getMonthData } from '@/budgetPlan';
import DividendProjectionCard from '@/components/analysis/DividendProjectionCard';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** « Projection des dividendes » in Investissements (all accounts): what the dividends could become in 20 years. */
export default function DividendProjection({ state }: { state: AppState }) {
  const [results, setResults] = useState<DivResults | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetchDividendHistory(state).then((r) => live && setResults(r)).catch(() => live && setFailed(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length]);
  const lines = useMemo(() => (results ? lineDividends(state, results) : []), [state, results]);
  const saving = (getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0) * 12;
  return (
    <section aria-label="Projection des dividendes" className={`${DASH_FRAME} col-span-full px-5 py-4 sm:px-6`}>
      <h2 className="mb-2 text-[15px] font-semibold text-ink">Projection des dividendes</h2>
      {failed ? <p className="text-[13px] text-ink-muted">L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). Réessaie plus tard.</p>
        : !results ? <p className="text-[13px] text-ink-muted">Lecture…</p>
        : <DividendProjectionCard lines={lines} savingDefault={saving || 3000} />}
    </section>
  );
}
