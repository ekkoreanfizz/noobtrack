import { useState, useEffect, useRef } from 'react';
import type { AppState, MultiYearState, Holding, BrokerEnvelope, BrokerOrder, SavingsAccount, EnvelopeAccount, RealEstateAsset, DcaSchedule } from '@/types';
import { defaultMultiYearState, defaultYearState } from '@/defaults';
import { useLocalStorage } from '@/useLocalStorage';
import { ThemeProvider } from '@/theme';
import { AuthProvider, useAuth } from '@/auth';
import { supabase } from '@/supabase';
import Dashboard from '@/components/Dashboard';
import Savings from '@/components/Savings';
import Budget from '@/components/Budget';
import Portfolio from '@/components/Portfolio';
import RealEstate from '@/components/RealEstate';
import EmployeeSavings from '@/components/EmployeeSavings';
import TaxSimulator from '@/components/TaxSimulator';
import Settings from '@/components/Settings';
import Sidebar, { type TabId } from '@/components/Sidebar';
import Login from '@/components/Login';

function useWealthSync(state: AppState, userId: string | null, loaded: boolean) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  useEffect(() => {
    if (!userId || !loaded) return;
    const sync = async () => {
      const s = stateRef.current;
      try {
        // Upsert all current data first (no delete-all to avoid cascade races)
        await Promise.all([
          (async () => {
            if (s.savingsAccounts.length > 0) {
              await supabase.from('savings_accounts').upsert(
                s.savingsAccounts.map((a) => ({ id: a.id, name: a.name, rate: a.rate, ceiling: a.ceiling, balance: a.balance })),
                { onConflict: 'id' },
              );
            }
          })(),
          (async () => {
            if (s.envelopes.length > 0) {
              await supabase.from('envelopes').upsert(
                s.envelopes.map((e) => ({ id: e.id, name: e.name, kind: e.kind, balance: e.balance })),
                { onConflict: 'id' },
              );
            }
          })(),
          (async () => {
            if (s.realEstateAssets.length > 0) {
              await supabase.from('real_estate_assets').upsert(
                s.realEstateAssets.map((a) => ({
                  id: a.id, name: a.name, kind: a.kind,
                  estimated_value: a.estimatedValue, remaining_credit: a.remainingCredit,
                  purchase_price: a.purchasePrice, purchase_date: a.purchaseDate,
                  monthly_rent: a.monthlyRent, monthly_charges: a.monthlyCharges,
                  loan_initial_capital: a.loanInitialCapital, loan_rate: a.loanRate,
                  loan_duration_months: a.loanDurationMonths,
                  loan_monthly_payment: a.loanMonthlyPayment,
                  loan_monthly_insurance: a.loanMonthlyInsurance,
                })),
                { onConflict: 'id' },
              );
            }
          })(),
          (async () => {
            if (s.holdings.length > 0) {
              await supabase.from('holdings').upsert(
                s.holdings.map((h) => ({
                  id: h.id, name: h.name, ticker: h.ticker, sectors: h.sectors,
                  type: h.type, qty: h.qty, pru: h.pru, price: h.price,
                  dividend: h.dividend, envelope_id: h.envelopeId ?? null,
                  manual_price: h.manualPrice ?? null,
                })),
                { onConflict: 'id' },
              );
            }
          })(),
          // broker_envelopes must be upserted BEFORE broker_orders (FK dependency)
          (async () => {
            if (s.brokerEnvelopes && s.brokerEnvelopes.length > 0) {
              await supabase.from('broker_envelopes').upsert(
                s.brokerEnvelopes.map((e) => ({ id: e.id, name: e.name, kind: e.kind, cash: e.cash, broker_id: e.brokerId ?? null })),
                { onConflict: 'id' },
              );
            }
          })(),
          (async () => {
            if (s.dcaSchedules && s.dcaSchedules.length > 0) {
              await supabase.from('dca_schedules').upsert(
                s.dcaSchedules.map((d) => ({
                  id: d.id, envelope_id: d.envelopeId, amount: d.amount,
                  frequency: d.frequency, day_of_month: d.dayOfMonth,
                  active: d.active, last_run: d.lastRun,
                })),
                { onConflict: 'id' },
              );
            }
          })(),
        ]);

        // Upsert broker_orders after envelopes are committed
        if (s.brokerOrders && s.brokerOrders.length > 0) {
          await supabase.from('broker_orders').upsert(
            s.brokerOrders.map((o) => ({
              id: o.id, date: o.date, side: o.side, ticker: o.ticker, name: o.name,
              qty: o.qty, price: o.price, envelope_id: o.envelopeId, fees: o.fees, ttf: o.ttf,
            })),
            { onConflict: 'id' },
          );
        }

        // Delete orphaned rows (rows in DB that no longer exist in local state)
        const currentIds = {
          savings: s.savingsAccounts.map((a) => a.id),
          envelopes: s.envelopes.map((e) => e.id),
          realEstate: s.realEstateAssets.map((a) => a.id),
          holdings: s.holdings.map((h) => h.id),
          brokerEnvelopes: (s.brokerEnvelopes ?? []).map((e) => e.id),
          brokerOrders: (s.brokerOrders ?? []).map((o) => o.id),
          dca: (s.dcaSchedules ?? []).map((d) => d.id),
        };

        const deleteOrphans = (table: string, ids: string[]) =>
          ids.length > 0
            ? supabase.from(table).delete().not('id', 'in', `(${ids.join(',')})`)
            : supabase.from(table).delete();

        // Delete orders BEFORE envelopes (FK cascade safety)
        await deleteOrphans('broker_orders', currentIds.brokerOrders);
        await deleteOrphans('broker_envelopes', currentIds.brokerEnvelopes);
        await Promise.all([
          deleteOrphans('savings_accounts', currentIds.savings),
          deleteOrphans('envelopes', currentIds.envelopes),
          deleteOrphans('real_estate_assets', currentIds.realEstate),
          deleteOrphans('holdings', currentIds.holdings),
          deleteOrphans('dca_schedules', currentIds.dca),
        ]);

        const savingsTotal = s.savingsAccounts.reduce((sum, a) => sum + a.balance, 0);
        const investmentsStocks = s.holdings.reduce((sum, h) => sum + h.qty * h.price, 0);
        const brokerCash = (s.brokerEnvelopes ?? []).reduce((sum, e) => sum + (e.cash ?? 0), 0);
        const investmentsTotal = investmentsStocks + brokerCash;
        const employeeSavingsTotal = s.envelopes
          .filter((e) => e.kind === 'entreprise')
          .reduce((sum, e) => sum + e.balance, 0);
        const realEstateTotal = s.realEstateAssets.reduce(
          (sum, a) => sum + (a.estimatedValue - a.remainingCredit),
          0,
        );
        const netWorth = savingsTotal + investmentsTotal + employeeSavingsTotal + realEstateTotal;
        const monthStart = new Date().toISOString().slice(0, 7) + '-01';

        await supabase.from('net_worth_snapshots').upsert({
          snap_date: monthStart,
          total_net_worth: +netWorth.toFixed(2),
          savings: +savingsTotal.toFixed(2),
          investments: +investmentsTotal.toFixed(2),
          employee_savings: +employeeSavingsTotal.toFixed(2),
          real_estate: +realEstateTotal.toFixed(2),
        }, { onConflict: 'snap_date,user_id' });
      } catch {
        // ignore sync errors — data still works locally
      }
    };
    sync();
  }, [state.savingsAccounts, state.envelopes, state.realEstateAssets, state.holdings, state.brokerEnvelopes, state.brokerOrders, state.dcaSchedules, userId]);
}

async function loadFromSupabase(): Promise<Partial<AppState> | null> {
  try {
    const [holdings, envs, orders, savings, envelopes, realEstate, dca] = await Promise.all([
      supabase.from('holdings').select('*'),
      supabase.from('broker_envelopes').select('*'),
      supabase.from('broker_orders').select('*'),
      supabase.from('savings_accounts').select('*'),
      supabase.from('envelopes').select('*'),
      supabase.from('real_estate_assets').select('*'),
      supabase.from('dca_schedules').select('*'),
    ]);

    if (holdings.error || envs.error || orders.error || savings.error || envelopes.error || realEstate.error || dca.error) {
      return null;
    }

    const result: Partial<AppState> = {
      holdings: (holdings.data ?? []).map((h: Record<string, unknown>) => ({
        id: String(h.id),
        name: String(h.name),
        ticker: String(h.ticker),
        sectors: (h.sectors as string[]) ?? [],
        type: (h.type as Holding['type']) ?? 'Action',
        qty: Number(h.qty),
        pru: Number(h.pru),
        price: Number(h.price),
        manualPrice: h.manual_price != null ? Number(h.manual_price) : null,
        dividend: Number(h.dividend) || 0,
        envelopeId: h.envelope_id ? String(h.envelope_id) : undefined,
      })) as Holding[],
      brokerEnvelopes: (envs.data ?? []).map((e: Record<string, unknown>) => ({
        id: String(e.id),
        name: String(e.name),
        kind: e.kind as BrokerEnvelope['kind'],
        cash: Number(e.cash),
        brokerId: e.broker_id ? String(e.broker_id) : undefined,
      })) as BrokerEnvelope[],
      brokerOrders: (orders.data ?? []).map((o: Record<string, unknown>) => ({
        id: String(o.id),
        date: String(o.date),
        side: o.side as BrokerOrder['side'],
        ticker: String(o.ticker),
        name: String(o.name),
        qty: Number(o.qty),
        price: Number(o.price),
        envelopeId: String(o.envelope_id),
        fees: Number(o.fees) || 0,
        ttf: Number(o.ttf) || 0,
      })) as BrokerOrder[],
      dcaSchedules: (dca.data ?? []).map((d: Record<string, unknown>) => ({
        id: String(d.id),
        envelopeId: String(d.envelope_id),
        amount: Number(d.amount),
        frequency: d.frequency as DcaSchedule['frequency'],
        dayOfMonth: Number(d.day_of_month),
        active: Boolean(d.active),
        lastRun: d.last_run ? String(d.last_run) : null,
      })) as DcaSchedule[],
    };

    result.savingsAccounts = (savings.data ?? []).map((a: Record<string, unknown>) => ({
      id: String(a.id),
      name: String(a.name),
      rate: Number(a.rate),
      ceiling: Number(a.ceiling),
      balance: Number(a.balance),
      isPreset: Boolean(a.is_preset),
      presetKey: a.preset_key ? String(a.preset_key) : undefined,
    })) as SavingsAccount[];
    result.envelopes = (envelopes.data ?? []).map((e: Record<string, unknown>) => ({
      id: String(e.id),
      name: String(e.name),
      kind: e.kind as EnvelopeAccount['kind'],
      balance: Number(e.balance),
    })) as EnvelopeAccount[];
    result.realEstateAssets = (realEstate.data ?? []).map((a: Record<string, unknown>) => ({
        id: String(a.id),
        name: String(a.name),
        kind: (a.kind as RealEstateAsset['kind']) ?? 'Résidence principale',
        estimatedValue: Number(a.estimated_value),
        remainingCredit: Number(a.remaining_credit),
        purchasePrice: Number(a.purchase_price) || 0,
        purchaseDate: a.purchase_date ? String(a.purchase_date) : null,
        monthlyRent: Number(a.monthly_rent) || 0,
        monthlyCharges: Number(a.monthly_charges) || 0,
        loanInitialCapital: Number(a.loan_initial_capital) || 0,
        loanRate: Number(a.loan_rate) || 0,
        loanDurationMonths: Number(a.loan_duration_months) || 0,
        loanMonthlyPayment: Number(a.loan_monthly_payment) || 0,
        loanMonthlyInsurance: Number(a.loan_monthly_insurance) || 0,
      })) as RealEstateAsset[];

    return result;
  } catch {
    return null;
  }
}

function AppInner() {
  const { user } = useAuth();
  const storageKey = user ? `fin-tracker-v2-${user.id}` : 'fin-tracker-v2';
  const [multi, setMulti] = useLocalStorage<MultiYearState>(storageKey, defaultMultiYearState);
  const [tab, setTab] = useState<TabId>('dashboard');
  const loadedRef = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const year = multi.currentYear;
  const state: AppState = multi.years[year] ?? defaultYearState(year);

  const set = (fn: (p: AppState) => AppState) =>
    setMulti((prev) => ({
      ...prev,
      years: { ...prev.years, [year]: fn(prev.years[year] ?? defaultYearState(year)) },
    }));

  useEffect(() => {
    const uid = user?.id ?? null;
    if (loadedRef.current === uid) return;
    loadedRef.current = uid;
    if (!uid) return;
    (async () => {
      const dbState = await loadFromSupabase();
      if (!dbState) { setLoaded(true); return; }
      setMulti((prev) => {
        const y = prev.currentYear;
        const current = prev.years[y] ?? defaultYearState(y);
        const merged = { ...current, ...dbState };
        // DB is source of truth — replace arrays entirely, don't merge with defaults
        merged.holdings = dbState.holdings ?? current.holdings;
        merged.brokerEnvelopes = dbState.brokerEnvelopes ?? current.brokerEnvelopes;
        merged.brokerOrders = dbState.brokerOrders ?? current.brokerOrders;
        merged.dcaSchedules = dbState.dcaSchedules ?? current.dcaSchedules;
        if (dbState.savingsAccounts) merged.savingsAccounts = dbState.savingsAccounts;
        if (dbState.envelopes) merged.envelopes = dbState.envelopes;
        if (dbState.realEstateAssets) merged.realEstateAssets = dbState.realEstateAssets;
        return {
          ...prev,
          years: { ...prev.years, [y]: merged },
        };
      });
      setLoaded(true);
    })();
  }, [user]);

  useWealthSync(state, user?.id ?? null, loaded);

  return (
    <div className="flex h-screen overflow-hidden bg-bg-base">
      <Sidebar tab={tab} setTab={setTab} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1400px] px-4 md:px-6 py-6">
          {tab === 'dashboard' && <Dashboard state={state} year={year} />}
          {tab === 'savings' && <Savings state={state} set={set} />}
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

function GatedApp() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg-base">
        <div className="text-ink-faint text-sm">Chargement…</div>
      </div>
    );
  }

  if (!session) return <Login />;
  return <AppInner />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <GatedApp />
      </AuthProvider>
    </ThemeProvider>
  );
}
