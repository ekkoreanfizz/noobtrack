import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { useYearLines } from '@/useYearLines';
import { realizedGains } from '@/realized';
import type { YearLine } from '@/yearStory';

/** Lines of the investments over a period of the Bilan, for the screen and the sheet of paper. `since`: first day of the month or year (a sale is dated, it counts even before the day the record starts). */
export interface BilanLines { any: boolean; /** Null while the prices are read. */ moves: YearLine[] | null; /** Gain of the sales, line by line, against what was paid. */ sales: Map<string, number>; realized: number }

export function useBilanInvest(state: AppState, from: string, to: string, since: string): BilanLines {
  const any = useMemo(() => computePositions(state).some((p) => p.qty > 0 && p.value > 0), [state]);
  const moves = useYearLines(state, from, to);
  const sales = useMemo(() => {
    const m = new Map<string, number>(), upTo = (keep: (d: string) => boolean) => realizedGains({ brokerOrders: state.brokerOrders.filter((o) => keep(o.date.slice(0, 10))) }).lines;
    for (const l of upTo((d) => d <= to)) m.set(l.ticker, (m.get(l.ticker) ?? 0) + l.gain);
    for (const l of upTo((d) => d < since)) m.set(l.ticker, (m.get(l.ticker) ?? 0) - l.gain);
    return m;
  }, [state.brokerOrders, since, to]);
  return { any, moves, sales, realized: [...sales.values()].reduce((s, v) => s + v, 0) };
}
