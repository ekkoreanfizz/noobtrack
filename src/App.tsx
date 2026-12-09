import { useState, useEffect, useRef } from 'react';
import type { AppState, MultiYearState } from '@/types';
import { defaultMultiYearState, defaultYearState } from '@/defaults';
import { useLocalStorage } from '@/useLocalStorage';
import { ThemeProvider } from '@/theme';
import { recordDailySnapshots } from '@/localSnapshots';
import { MAIN_STATE_KEY } from '@/backup';
import Dashboard from '@/components/Dashboard';
import Savings from '@/components/Savings';
import Budget from '@/components/Budget';
import Portfolio from '@/components/Portfolio';
import RealEstate from '@/components/RealEstate';
import EmployeeSavings from '@/components/EmployeeSavings';
import TaxSimulator from '@/components/TaxSimulator';
import Settings from '@/components/Settings';
import Sidebar, { type TabId } from '@/components/Sidebar';

/**
 * Before going local-only, each signed-in user had their own storage key
 * (`fin-tracker-v2-<user id>`). On first launch, adopt the richest of those
 * so data already present in this browser is not lost.
 */
function adoptLegacyUserState() {
  try {
    if (localStorage.getItem(MAIN_STATE_KEY)) return;
    let best: string | null = null;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(`${MAIN_STATE_KEY}-`)) continue;
      const v = localStorage.getItem(k);
      if (v && (!best || v.length > best.length)) best = v;
    }
    if (best) localStorage.setItem(MAIN_STATE_KEY, best);
  } catch {
    // storage unavailable: start from defaults
  }
}
adoptLegacyUserState();

/** Record today's portfolio / net-worth point, at most every 30 s while editing. */
function useDailySnapshots(state: AppState) {
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const t = setTimeout(() => recordDailySnapshots(stateRef.current), 30_000);
    return () => clearTimeout(t);
  }, [state.holdings, state.brokerEnvelopes, state.savingsAccounts, state.envelopes, state.realEstateAssets]);
  useEffect(() => {
    recordDailySnapshots(stateRef.current);
  }, []);
}

function AppInner() {
  const [multi, setMulti] = useLocalStorage<MultiYearState>(MAIN_STATE_KEY, defaultMultiYearState);
  const [tab, setTab] = useState<TabId>('dashboard');

  const year = multi.currentYear;
  const state: AppState = multi.years[year] ?? defaultYearState(year);

  const set = (fn: (p: AppState) => AppState) =>
    setMulti((prev) => ({
      ...prev,
      years: { ...prev.years, [year]: fn(prev.years[year] ?? defaultYearState(year)) },
    }));

  useDailySnapshots(state);

  return (
    <div className="flex h-screen overflow-hidden bg-bg-base">
      <Sidebar tab={tab} setTab={setTab} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1400px] px-4 md:px-6 py-6">
          {tab === 'dashboard' && <Dashboard state={state} year={year} />}
          {tab === 'savings' && <Savings state={state} set={set} year={year} />}
          {tab === 'investments' && <Portfolio state={state} set={set} />}
          {tab === 'employeeSavings' && <EmployeeSavings state={state} set={set} />}
          {tab === 'realestate' && <RealEstate state={state} set={set} />}
          {tab === 'budget' && <Budget state={state} set={set} />}
          {tab === 'tax' && <TaxSimulator state={state} />}
          {tab === 'settings' && <Settings state={state} set={set} />}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  );
}
