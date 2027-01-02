import { store } from '@/store';
import { useUiZoom } from '@/uiZoom';
import UpdateBanner from '@/components/UpdateBanner';
import { runDueSchedules } from '@/dcaRun';
import UndoToast from '@/components/UndoToast';
import { isMarketTab, keepMarketTab, lastMarketTab } from '@/components/market/MarketHead';
import ErrorBoundary from '@/components/ErrorBoundary';
import StorageAlert from '@/components/StorageAlert';
import { useAutoQuotes } from '@/useAutoQuotes';
import { useWarmCloses } from '@/useWarmCloses';
import { useFillIsins } from '@/useIsins';
import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import type { AppState, MultiYearState } from '@/types';
import { defaultMultiYearState, defaultYearState, demoMultiYearState } from '@/defaults';
import { profileForNewYear } from '@/taxReturn';
import { carryOldBudget } from '@/budgetPlan';
import { useLocalStorage } from '@/useLocalStorage';
import { ThemeProvider, useTheme } from '@/theme';
import { recordDailySnapshots } from '@/localSnapshots';
import { MAIN_STATE_KEY, FIRST_SEEN_KEY, clearAllLocalData } from '@/backup';
import Welcome from '@/components/Welcome';
import Dashboard from '@/components/Dashboard';
// Pages other than the home page load when first opened (faster start), then all in the background.
const LOADERS = {
  savings: () => import('@/components/Savings'),
  budget: () => import('@/components/Budget'),
  investments: () => import('@/components/Portfolio'),
  analysis: () => import('@/components/Analysis'),
  market: () => import('@/components/Market'),
  sectors: () => import('@/components/Sectors'),
  agenda: () => import('@/components/Agenda'),
  resources: () => import('@/components/Resources'),
  realestate: () => import('@/components/RealEstate'),
  credits: () => import('@/components/Credits'),
  future: () => import('@/components/Future'),
  valuables: () => import('@/components/Valuables'),
  employeeSavings: () => import('@/components/EmployeeSavings'),
  tax: () => import('@/components/TaxSimulator'),
  settings: () => import('@/components/Settings'),
  bilan: () => import('@/components/BilanPage'),
} satisfies Partial<Record<TabId, () => Promise<unknown>>>;
const Savings = lazy(LOADERS.savings);
const Budget = lazy(LOADERS.budget);
const Portfolio = lazy(LOADERS.investments);
const Analysis = lazy(LOADERS.analysis);
const Market = lazy(LOADERS.market);
const Sectors = lazy(LOADERS.sectors);
const Agenda = lazy(LOADERS.agenda);
const Resources = lazy(LOADERS.resources);
const RealEstate = lazy(LOADERS.realestate);
const Credits = lazy(LOADERS.credits);
const Future = lazy(LOADERS.future);
const Valuables = lazy(LOADERS.valuables);
const EmployeeSavings = lazy(LOADERS.employeeSavings);
const TaxSimulator = lazy(LOADERS.tax);
const Settings = lazy(LOADERS.settings);
const BilanPage = lazy(LOADERS.bilan);
import Sidebar, { MobileNav, QUICK_ACTION_EVENT, type TabId, type QuickAction, type Hints } from '@/components/Sidebar';
import { wealthTotals } from '@/wealth';
import { monthTotals } from '@/budgetYear';
import { loadScpiPrices, withScpiPrices } from '@/scpiPrices';
import { refreshAllPrices, applyFx, fillMissingExposure } from '@/quotes';
import { useFx } from '@/fx';
import { syncCredits } from '@/realEstate';
import { eur0 } from '@/format';
import { startSlidingMarks } from '@/slidingMark';
import { startSavedMarks } from '@/savedMark';
import Loading from '@/components/Loading';
import { useEveningSync } from '@/automations';
import { useBankSync } from '@/bankLink';

/**
 * Before going local-only, each signed-in user had their own storage key
 * (`fin-tracker-v2-<user id>`). On first launch, adopt the richest of those
 * so data already present in this browser is not lost.
 */
function adoptLegacyUserState() {
  try {
    if (store.getItem(MAIN_STATE_KEY)) return;
    let best: string | null = null;
    for (const k of store.keys()) {
      if (!k.startsWith(`${MAIN_STATE_KEY}-`)) continue;
      const v = store.getItem(k);
      if (v && (!best || v.length > best.length)) best = v;
    }
    if (best) store.setItem(MAIN_STATE_KEY, best);
  } catch {
    // storage unavailable: start from defaults
  }
}
adoptLegacyUserState();
try {
  if (!store.getItem(FIRST_SEEN_KEY)) store.setItem(FIRST_SEEN_KEY, String(Date.now()));
} catch {
  /* storage unavailable */
}

/** Record today's portfolio / net-worth point, at most every 30 s while editing. */
function useDailySnapshots(state: AppState) {
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const t = setTimeout(() => recordDailySnapshots(stateRef.current), 30_000);
    return () => clearTimeout(t);
  }, [state.holdings, state.brokerOrders, state.brokerEnvelopes, state.savingsAccounts, state.envelopes, state.realEstateAssets, state.loans, state.valuables]);
  useEffect(() => {
    recordDailySnapshots(stateRef.current);
  }, []);
}

/** Nothing saved yet in this browser: show the welcome screen. */
const isFirstRun = (() => {
  try {
    return store.getItem(MAIN_STATE_KEY) == null;
  } catch {
    return false;
  }
})();

function AppInner() {
  useUiZoom();
  useEffect(startSlidingMarks, []);
  useEffect(startSavedMarks, []);
  const [multi, setMulti] = useLocalStorage<MultiYearState>(MAIN_STATE_KEY, defaultMultiYearState);
  const { appearance } = useTheme();
  const [tab, setTab] = useState<TabId>(() => appearance.startPage as TabId);
  const [ratesFirst, setRatesFirst] = useState(false);
  const [welcome, setWelcome] = useState(isFirstRun);

  // New calendar year: archive the previous one and continue from the same balances,
  // with this year's own savings matrix and month-by-month budget (the year's base budget carries on).
  // Every dated entry (orders, deposits) is kept; the Bilan can still show the past years.
  // Once the home page is shown, the other pages load in the background: no wait when opening them.
  useEffect(() => {
    const t = window.setTimeout(() => { for (const load of Object.values(LOADERS)) void load(); }, 1500);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    const now = new Date().getFullYear();
    if (multi.currentYear >= now) return;
    setMulti((prev) => {
      if (prev.currentYear >= now) return prev;
      const last = prev.years[prev.currentYear] ?? defaultYearState(now);
      return { ...prev, currentYear: now, years: { ...prev.years, [now]: { ...last, savingsMatrix: defaultYearState(now).savingsMatrix, budgetMonths: {}, taxProfile: profileForNewYear(last.taxProfile) } } };
    });
  }, [multi.currentYear, setMulti]);

  // Lines typed in one month only, before changes held for the next months: taken over once.
  const carried = !!multi.years[multi.currentYear]?.budgetCarried;
  useEffect(() => { if (!welcome && !carried) setMulti(carryOldBudget); }, [welcome, carried, setMulti]);

  const year = multi.currentYear;
  const state: AppState = multi.years[year] ?? defaultYearState(year);
  const stateFor = useCallback((y: number) => multi.years[y], [multi.years]);

  const set = (fn: (p: AppState) => AppState) =>
    setMulti((prev) => ({
      ...prev,
      years: { ...prev.years, [year]: fn(prev.years[year] ?? defaultYearState(year)) },
    }));

  /** Changes a past year (tax return of last year's income). */
  const setYear = (y: number, fn: (p: AppState) => AppState) => setMulti((prev) => (prev.years[y] ? { ...prev, years: { ...prev.years, [y]: fn(prev.years[y]) } } : prev));

  useDailySnapshots(welcome ? defaultYearState(year) : state);
  useAutoQuotes(state, set, !welcome && !multi.demo);
  useWarmCloses(state, !welcome && !multi.demo);
  useFillIsins(state, set, !welcome && !multi.demo);
  useEveningSync(state);
  useBankSync(state, set, !welcome && !multi.demo);

  // Capital still due on property loans: recalculated each month from the loan.
  useEffect(() => {
    if (welcome) return;
    if (syncCredits(state) !== state) set((p) => syncCredits(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, welcome]);

  // Scheduled payments due (monthly or weekly): recorded at launch, whatever page opens first.
  useEffect(() => {
    if (welcome) return;
    set((p) => runDueSchedules(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, welcome]);

  // Shares without sector or country: filled once at start (Yahoo for the sector, ISIN or listing for the country).
  useEffect(() => {
    if (welcome) return;
    void fillMissingExposure(state, set);
    if (state.holdings.some((h) => h.type === 'SCPI')) void loadScpiPrices().then((list) => set((p) => withScpiPrices(p, list)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcome]);

  // New dollar rate (ECB, once per working day): revalue the lines quoted in dollars.
  const fx = useFx(state.brokerEnvelopes.some((e) => e.currency === 'USD') || state.holdings.some((h) => h.currency === 'USD'));
  useEffect(() => {
    if (fx) set((p) => applyFx(p, fx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx?.usd, fx?.date]);

  const startEmpty = () => {
    setMulti({ ...defaultMultiYearState });
    setWelcome(false);
  };
  const leaveDemo = () => {
    if (!window.confirm('Effacer toutes les données d’exemple et commencer vide ?')) return;
    void clearAllLocalData().then(() => {
      store.setItem(MAIN_STATE_KEY, JSON.stringify(defaultMultiYearState));
      window.location.reload();
    });
  };

  if (welcome) {
    return (
      <Welcome
        onEmpty={startEmpty}
        onDemo={() => { setMulti(demoMultiYearState()); setWelcome(false); }}
      />
    );
  }

  const totals = wealthTotals(state, year);
  // Amounts of the menu: turned off in Réglages › Général.
  const debt = totals.realEstateDebt + totals.otherDebt, month = monthTotals(state, new Date().getMonth());
  const hints: Hints = !appearance.menuAmounts ? {} : {
    dashboard: Math.abs(totals.netWorth) >= 0.5 ? eur0(totals.netWorth) : undefined,
    credits: debt > 0 ? eur0(debt) : undefined,
    budget: month.income > 0 ? `${month.reste < 0 ? 'manque' : 'reste prévu'} ${eur0(Math.abs(month.reste))}` : undefined,
    savings: state.savingsAccounts.length ? eur0(totals.savingsTotal) : undefined,
    investments: state.brokerEnvelopes.length ? eur0(totals.investmentsTotal) : undefined,
    employeeSavings: totals.employeeSavingsTotal > 0 ? eur0(totals.employeeSavingsTotal) : undefined,
    realestate: state.realEstateAssets.length ? eur0(totals.realEstateNet) : undefined,
    valuables: state.valuables?.length ? eur0(totals.valuablesTotal) : undefined,
  };

  /** `ratesFirst`: the pages that lead to Réglages are about the official rates, the menu is not. */
  const go = (t: TabId, ratesFirst = false) => {
    if (isMarketTab(t)) keepMarketTab(t);
    setTab(t);
    setRatesFirst(ratesFirst);
    document.getElementById('main-scroll')?.scrollTo({ top: 0 });
  };
  const fromMenu = (t: TabId) => go(t === 'market' ? lastMarketTab() : t);
  // Quick actions: open the right page, then let it open its own form.
  const onAction = (a: QuickAction) => {
    if (a === 'refresh') { void refreshAllPrices(state, set); return; }
    const page: Record<Exclude<QuickAction, 'refresh'>, TabId> = { order: 'investments', addAccount: 'investments', deposit: 'savings', addSavings: 'savings', expense: 'budget', budget: 'budget', addProperty: 'realestate' };
    go(page[a]);
    // The page may still be loading (its code, then its first display): the action is sent again every
    // 100 ms until the page takes it (it cancels the event), for 3 seconds at most. Opening the page is enough for 'budget'.
    if (a === 'budget') return;
    const load = (LOADERS as Partial<Record<TabId, () => Promise<unknown>>>)[page[a]];
    void (load ? load() : Promise.resolve()).then(() => {
      let tries = 0;
      const send = () => {
        const taken = !window.dispatchEvent(new CustomEvent(QUICK_ACTION_EVENT, { detail: a, cancelable: true }));
        if (!taken && ++tries < 30) window.setTimeout(send, 100);
      };
      window.setTimeout(send, 50);
    });
  };

  return (
    <div className="flex h-[calc(100vh/var(--ui-zoom,1))] overflow-hidden bg-bg-base">
      <Sidebar tab={tab} setTab={fromMenu} hints={hints} />

      <main id="main-scroll" className="flex-1 overflow-y-auto">
        <MobileNav tab={tab} setTab={fromMenu} onAction={onAction} />
        {multi.demo && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent-amber/40 bg-warn-bg px-6 py-2 text-sm text-ink">
            <span>Données d’exemple : rien de tout ça n’est à toi.</span>
            <button onClick={leaveDemo} className="btn-primary text-xs">Effacer l’exemple et commencer vide</button>
          </div>
        )}
        <div className="mx-auto max-w-[2080px] px-4 pt-6 pb-28 md:px-10 md:pt-6 md:pb-4">
          <UpdateBanner />
          <StorageAlert />
          <ErrorBoundary what="Cette page" on={tab}>
          <Suspense fallback={<Loading text="Chargement…" page />}>
            <div key={tab} className="page-in">
            {tab === 'dashboard' && <Dashboard state={state} year={year} set={set} go={(t) => go(t, true)} onAction={onAction} />}
            {tab === 'savings' && <Savings state={state} set={set} year={year} go={go} />}
            {tab === 'investments' && <Portfolio state={state} set={set} />}
            {tab === 'analysis' && <Analysis state={state} set={set} />}
            {tab === 'market' && <Market state={state} go={go} />}
            {tab === 'marketWeek' && <Market key="semaine" state={state} week set={set} go={go} />}
            {tab === 'sectors' && <Sectors state={state} />}
            {tab === 'agenda' && <Agenda state={state} go={go} />}
            {tab === 'resources' && <Resources state={state} set={set} />}
            {tab === 'employeeSavings' && <EmployeeSavings state={state} set={set} year={year} />}
            {tab === 'realestate' && <RealEstate state={state} set={set} go={go} />}
            {tab === 'credits' && <Credits state={state} set={set} go={go} />}
            {tab === 'valuables' && <Valuables state={state} set={set} />}
            {tab === 'budget' && <Budget state={state} set={set} year={year} stateFor={stateFor} setYear={setYear} />}
            {tab === 'tax' && <TaxSimulator state={state} set={set} go={(t) => go(t, true)} stateFor={stateFor} setYear={setYear} />}
            {tab === 'settings' && <Settings key={ratesFirst ? 'taux' : 'reglages'} state={state} set={set} year={year} first={ratesFirst ? 'rates' : 'general'} />}
            {tab === 'future' && <Future state={state} set={set} />}
            {tab === 'bilan' && <BilanPage state={state} year={year} years={Object.keys(multi.years).map(Number)} stateFor={stateFor} />}
            </div>
          </Suspense>
          </ErrorBoundary>
        </div>
        <UndoToast set={set} />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary what="L’appli"><AppInner /></ErrorBoundary>
    </ThemeProvider>
  );
}
