import { useEffect, useRef } from 'react';
import type { AppState } from '@/types';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import { readAutomations } from '@/automations';

const MIN = 60_000;
/** Paris and New York opening hours, in minutes since midnight (computer's time, France). */
const EU = { open: 9 * 60, close: 17 * 60 + 30 };
const US = { open: 15 * 60 + 30, close: 22 * 60 };
/** Minutes after the close before the last read, so that Yahoo has the closing price. */
const AFTER_CLOSE = 10;

/**
 * Whether the prices should be read again now:
 * - at launch, unless they were read less than 5 minutes ago;
 * - every `every` minutes while a market is open (Monday to Friday), 30 unless changed in « Réglages › Automatismes »; 0: only at launch;
 * - once after each close (17h40 for Paris, 22h10 for New York if there are lines in dollars), so that
 *   the day's point of the history keeps the closing price when the app is still open.
 */
export function shouldRefresh(now: Date, last: number | null, hasUsd: boolean, atLaunch: boolean, every = 30): boolean {
  const since = last === null ? Infinity : now.getTime() - last;
  if (atLaunch) return since >= 5 * MIN;
  if (!every) return false;
  const day = now.getDay();
  if (day === 0 || day === 6) return false;
  const m = now.getHours() * 60 + now.getMinutes();
  const open = (mk: { open: number; close: number }) => m >= mk.open && m < mk.close;
  if ((open(EU) || (hasUsd && open(US))) && since >= every * MIN) return true;
  // Last read after a close: due if the latest read was before that close (+ margin).
  const lastRead = last === null ? null : new Date(last);
  const afterClose = (close: number) => {
    if (m < close + AFTER_CLOSE) return false;
    const due = new Date(now); due.setHours(0, close + AFTER_CLOSE, 0, 0);
    return !lastRead || lastRead < due;
  };
  return afterClose(EU.close) || (hasUsd && afterClose(US.close));
}

/** Reads the prices by itself: at launch, during the trading day, and after the close. */
export function useAutoQuotes(state: AppState, set: (fn: (p: AppState) => AppState) => void, enabled: boolean) {
  const ref = useRef({ state, set });
  ref.current = { state, set };
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    let lastTry = 0; // a failed read (offline, Yahoo down) is tried again 5 minutes later, not every minute
    const tick = async (atLaunch: boolean) => {
      const { state: s, set: write } = ref.current;
      if (busy || !s.brokerOrders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA')) return;
      const hasUsd = s.holdings.some((h) => h.currency === 'USD');
      if (!atLaunch && Date.now() - lastTry < 5 * MIN) return;
      if (!shouldRefresh(new Date(), lastQuotesAt(), hasUsd, atLaunch, readAutomations().every)) return;
      busy = true;
      lastTry = Date.now();
      try { await refreshAllPrices(s, write); } catch { /* offline: next minute */ } finally { busy = false; }
    };
    void tick(true);
    const id = window.setInterval(() => void tick(false), MIN);
    return () => window.clearInterval(id);
  }, [enabled]);
}
