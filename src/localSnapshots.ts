import { store } from '@/store';
import { employeeTotal } from '@/employee';
import { useEffect, useState } from 'react';
import type { AppState, Snapshot } from '@/types';
import { valuablesTotals } from '@/valuables';
import { portfolioTotals } from '@/positions';

/**
 * Local history of the portfolio and of net worth, stored in the browser.
 * Replaces the former Supabase tables `portfolio_snapshots` and
 * `net_worth_snapshots` (and the server-side daily cron): one point per day,
 * rewritten while the app is open, so the last value of the day wins.
 */

export interface NetWorthSnapshot {
  date: string;
  total: number;
  savings: number;
  investments: number;
  employeeSavings: number;
  realEstate: number;
  /** Objets de valeur (kept apart since 1.4.0; before, the total had them without a post). */
  valuables?: number;
  /** Loans that are not on a property, as a negative amount (since 1.9.17). */
  loans?: number;
}

export const PORTFOLIO_SNAPSHOTS_KEY = 'portfolio-snapshots-v1';
export const NET_WORTH_SNAPSHOTS_KEY = 'networth-snapshots-v1';
const CHANGE_EVENT = 'local-snapshots-changed';

function read<T>(key: string): T[] {
  try {
    const raw = store.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T extends { date: string }>(key: string, rows: T[]) {
  try {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    store.setItem(key, JSON.stringify(sorted));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: key }));
  } catch {
    // storage full or unavailable: history is a convenience, never block the app
  }
}

function upsert<T extends { date: string }>(key: string, row: T) {
  const rows = read<T>(key).filter((r) => r.date !== row.date);
  rows.push(row);
  write(key, rows);
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const todayLocal = () => {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

/** Compute today's figures from the app state and store them. */
export function recordDailySnapshots(s: AppState) {
  const pf = portfolioTotals(s);
  const cost = pf.stocksCost;
  const brokerCash = pf.totalCash;
  const investments = pf.totalValue;
  const savings = s.savingsAccounts.reduce((sum, a) => sum + a.balance, 0);
  const employeeSavings = employeeTotal(s);
  const realEstate = s.realEstateAssets.reduce((sum, a) => sum + (a.estimatedValue - a.remainingCredit), 0);
  const valuables = valuablesTotals(s).value;
  const loans = -(s.loans ?? []).reduce((sum, l) => sum + (l.remainingCredit || 0), 0);
  const date = todayLocal();

  // Nothing entered yet: do not start the history with a meaningless zero.
  if (investments === 0 && savings === 0 && employeeSavings === 0 && realEstate === 0 && valuables === 0 && loans === 0) return;

  // Once followed, accounts emptied are written at 0: without that day, the result of the last sale would be missing.
  if (investments > 0 || (read<Snapshot>(PORTFOLIO_SNAPSHOTS_KEY).at(-1)?.value ?? 0) > 0) {
    upsert<Snapshot>(PORTFOLIO_SNAPSHOTS_KEY, { date, value: round2(investments), cost: round2(cost + brokerCash) });
  }
  upsert<NetWorthSnapshot>(NET_WORTH_SNAPSHOTS_KEY, {
    date,
    total: round2(savings + investments + employeeSavings + realEstate + valuables + loans),
    savings: round2(savings),
    investments: round2(investments),
    employeeSavings: round2(employeeSavings),
    realEstate: round2(realEstate),
    valuables: round2(valuables),
    ...(loans ? { loans: round2(loans) } : {}),
  });
}

function useStoredRows<T>(key: string): T[] {
  const [rows, setRows] = useState<T[]>(() => read<T>(key));
  useEffect(() => {
    const refresh = () => setRows(read<T>(key));
    const onLocal = (e: Event) => {
      if ((e as CustomEvent).detail === key) refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) refresh();
    };
    window.addEventListener(CHANGE_EVENT, onLocal);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onLocal);
      window.removeEventListener('storage', onStorage);
    };
  }, [key]);
  return rows;
}

export const usePortfolioSnapshots = () => useStoredRows<Snapshot>(PORTFOLIO_SNAPSHOTS_KEY);
export const useNetWorthSnapshots = () => useStoredRows<NetWorthSnapshot>(NET_WORTH_SNAPSHOTS_KEY);
