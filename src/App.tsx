import { useState, useEffect, useRef } from 'react';
import type { AppState, MultiYearState } from '@/types';
import { defaultMultiYearState, defaultYearState, demoMultiYearState } from '@/defaults';
import { useLocalStorage } from '@/useLocalStorage';
import { ThemeProvider } from '@/theme';
import { recordDailySnapshots } from '@/localSnapshots';
import { MAIN_STATE_KEY, clearAllLocalData } from '@/backup';
import Welcome from '@/components/Welcome';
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
  }, [state.holdings, state.brokerOrders, state.brokerEnvelopes, state.savingsAccounts, state.envelopes, state.realEstateAssets]);
  useEffect(() => {
    recordDailySnapshots(stateRef.current);
  }, []);
}

/** Nothing saved yet in this browser: show the welcome screen. */
const isFirstRun = (() => {
  try {
    return localStorage.getItem(MAIN_STATE_KEY) == null;
  } catch {
    return false;
  }
})();

function AppInner() {
  const [multi, setMulti] = useLocalStorage<MultiYearState>(MAIN_STATE_KEY, defaultMultiYearState);
  const [tab, setTab] = useState<TabId>('dashboard');
  const [welcome, setWelcome] = useState(isFirstRun);

  // New calendar year: archive the previous one and continue from the same balances,
  // with this year's own savings matrix. Every dated entry (orders, deposits) is kept.
  useEffect(() => {
    const now = new Date().getFullYear();
    if (multi.currentYear >= now) return;
    setMulti((prev) => {
      if (prev.currentYear >= now) return prev;
      const last = prev.years[prev.currentYear] ?? defaultYearState(now);
      return { ...prev, currentYear: now, years: { ...prev.years, [now]: { ...last, savingsMatrix: defaultYearState(now).savingsMatrix } } };
    });
  }, [multi.currentYear, setMulti]);

  const year = multi.currentYear;
  const state: AppState = multi.years[year] ?? defaultYearState(year);

  const set = (fn: (p: AppState) => AppState) =>
    setMulti((prev) => ({
      ...prev,
      years: { ...prev.years, [year]: fn(prev.years[year] ?? defaultYearState(year)) },
    }));

  useDailySnapshots(welcome ? defaultYearState(year) : state);

  const startEmpty = () => {
    setMulti({ ...defaultMultiYearState });
    setWelcome(false);
  };
  const leaveDemo = () => {
    if (!window.confirm('Effacer toutes les données d’exemple et commencer vide ?')) return;
    clearAllLocalData();
    localStorage.setItem(MAIN_STATE_KEY, JSON.stringify(defaultMultiYearState));
    window.location.reload();
  };

  if (welcome) {
    return (
      <Welcome
        onEmpty={startEmpty}
        onDemo={() => { setMulti(demoMultiYearState()); setWelcome(false); }}
      />
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-bg-base">
      <Sidebar tab={tab} setTab={setTab} />

      <main className="flex-1 overflow-y-auto">
        {multi.demo && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent-amber/40 bg-accent-amber/10 px-6 py-2.5 text-sm text-ink">
            <span>Données d’exemple : rien de tout ça n’est à toi.</span>
            <button onClick={leaveDemo} className="btn-primary text-xs">Effacer l’exemple et commencer vide</button>
          </div>
        )}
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
