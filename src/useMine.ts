import { useMemo } from 'react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { cleanName } from '@/recap';
import type { OwnName } from '@/textTitles';
import { useLocalStorage } from '@/useLocalStorage';
import { WATCH_KEY, type WatchItem } from '@/watchlist';

/** What a title is for the user: held, followed in the watchlist, or neither. */
export type Tie = 'mine' | 'watch' | null;

export function useMine(state: AppState) {
  const [watch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  return useMemo(() => {
    const held = new Map(computePositions(state).filter((p) => p.qty > 0).map((p) => [p.ticker.toUpperCase(), cleanName(p.name)]));
    const followed = new Map(watch.map((w) => [w.symbol.toUpperCase(), w.name]));
    const own: OwnName[] = [...followed, ...held].filter(([symbol]) => symbol).map(([symbol, name]) => ({ symbol, name }));
    const tie = (symbol: string | null): Tie => (!symbol ? null : held.has(symbol.toUpperCase()) ? 'mine' : followed.has(symbol.toUpperCase()) ? 'watch' : null);
    const nameOf = (symbol: string) => held.get(symbol.toUpperCase()) ?? followed.get(symbol.toUpperCase());
    return { own, tie, nameOf, held, followed };
  }, [state, watch]);
}
