import { plannedSavings } from '@/budgetPlan';
import { useMemo, useState, type ReactNode } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import { Wallet, PiggyBank, TrendingUp, Home, Target, TrendingDown, X } from 'lucide-react';
import type { AppState } from '@/types';
import { eur0, fr, qty } from '@/format';
import { Panel } from '@/components/ui';
import { useChartColors } from '@/theme';
import { useNetWorthSnapshots } from '@/localSnapshots';
import { computePositions, portfolioTotals } from '@/positions';

interface NetWorthPoint {
  date: string;
  value: number;
}

const PIE_COLORS = [
  '#3dd68c', '#4d9eff', '#a78bfa', '#f59e0b', '#f43f5e', '#14b8a6', '#eab308',
  '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1', '#d4af37',
];

interface PieSlice {
  name: string;
  value: number;
  group: string;
}

function renderSliceLabel(props: PieLabelRenderProps) {
  const { name, cx, cy, midAngle, outerRadius, percent } = props as unknown as {
    name: string; value: number; cx: number; cy: number; midAngle: number; outerRadius: number; percent: number;
  };
  if (!percent || percent < 0.04) return null;
  const rad = (midAngle * Math.PI) / 180;
  const labelR = outerRadius + 28;
  const x = cx + labelR * Math.cos(-rad);
  const y = cy + labelR * Math.sin(-rad);
  return (
    <text x={x} y={y} textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" style={{ fontSize: 11, fontWeight: 600, fill: 'currentColor', opacity: 0.85 }}>
      <tspan x={x} dy="-0.5em">{String(name)}</tspan>
      <tspan x={x} dy="1.1em" style={{ fontWeight: 700, opacity: 1 }}>{fr((percent * 100), 1)}&nbsp;%</tspan>
    </text>
  );
}

interface BreakdownChip {
  label: string;
  value: string;
}

interface BreakdownItem {
  label: string;
  sublabel?: string;
  value: number;
  color: string;
  chips?: BreakdownChip[];
}

interface KpiModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon: ReactNode;
  total: number;
  totalLabel: string;
  breakdownTitle: string;
  breakdown: BreakdownItem[];
  footer?: ReactNode;
}

function KpiDetailModal({ open, onClose, title, icon, total, totalLabel, breakdownTitle, breakdown, footer }: KpiModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-line bg-bg-base shadow-xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line-soft">
          <div className="flex items-center gap-2.5">
            {icon}
            <h3 className="text-base font-bold text-ink">{title}</h3>
          </div>
          <button onClick={onClose} className="text-ink-faint hover:text-ink transition rounded-lg p-1 hover:bg-bg-hover">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[80vh] overflow-y-auto">
          {/* Total pill */}
          <div className="flex items-center justify-between rounded-xl border border-line-soft bg-bg-panel px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{totalLabel}</span>
            <span className="num text-lg font-bold text-ink">{eur0(total)}</span>
          </div>

          {/* Breakdown list */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint px-0.5">{breakdownTitle}</h4>
            {breakdown.length === 0 ? (
              <p className="text-sm text-ink-faint px-1">Aucune donnée à afficher.</p>
            ) : (
              breakdown.map((item) => {
                const pct = total > 0 ? (item.value / total) * 100 : 0;
                return (
                  <div key={item.label} className="rounded-xl border border-line-soft bg-bg-panel/60 p-3 space-y-2.5">
                    {/* Row 1: color dot + name + total */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${item.color}`} />
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-ink block truncate">{item.label}</span>
                          {item.sublabel && <span className="text-[11px] text-ink-faint block">{item.sublabel}</span>}
                        </div>
                      </div>
                      <span className="num text-sm font-bold text-ink shrink-0">{eur0(item.value)}</span>
                    </div>

                    {/* Row 2: chips */}
                    {item.chips && item.chips.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.chips.map((chip) => (
                          <div key={chip.label} className="flex items-center gap-1 rounded-md bg-bg-hover border border-line-soft px-2 py-0.5">
                            <span className="text-[10px] font-medium text-ink-faint uppercase tracking-wide">{chip.label}</span>
                            <span className="num text-[11px] font-bold text-ink">{chip.value}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Row 3: progress bar */}
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-bg-hover overflow-hidden">
                        <div className={`h-full rounded-full ${item.color} transition-all duration-500`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="num text-[10px] text-ink-faint block text-right">{fr(pct, 1)}&nbsp;% du total</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {footer}
        </div>
      </div>
    </div>
  );
}

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export default function Dashboard({ state, year }: { state: AppState; year: number }) {
  const cc = useChartColors();

  const totals = useMemo(() => {
    const savingsTotal = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
    // Same computation as the Investissements page (orders are the source of truth).
    const pf = portfolioTotals(state);
    const investmentsTotal = pf.totalValue;
    const employeeSavingsTotal = state.envelopes
      .filter((e) => e.kind === 'entreprise')
      .reduce((s, e) => s + e.balance, 0);
    const realEstateNet = state.realEstateAssets.reduce(
      (s, a) => s + (a.estimatedValue - a.remainingCredit),
      0,
    );
    const netWorth = savingsTotal + investmentsTotal + employeeSavingsTotal + realEstateNet;

    const savingsInterest = state.savingsAccounts.reduce((sum, a) => {
      const eff = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
      return sum + (eff * a.rate) / 100;
    }, 0);

    // Latent gain on securities only: cash is neither a cost nor a gain.
    const investPv = pf.pnl;
    const investPvPct = pf.pnlPct;

    const ytdContribution = Object.values(state.savingsMatrix).reduce(
      (sum, months) =>
        sum + Object.values(months).reduce((s, v) => s + (v ?? 0), 0),
      0,
    ) + (state.brokerOrders ?? [])
      .filter((o) => (o.ticker === 'DCA' || o.ticker === 'DEPOT') && o.date.startsWith(String(year)))
      .reduce((s, o) => s + o.qty * o.price, 0)
    + (state.savingsDeposits ?? [])
      .filter((d) => d.date.startsWith(String(year)))
      .reduce((s, d) => s + d.amount, 0);

    return {
      savingsTotal,
      investmentsTotal,
      employeeSavingsTotal,
      realEstateNet,
      netWorth,
      savingsInterest,
      investPv,
      investPvPct,
      ytdContribution,
    };
  }, [state, year]);

  const pieData = useMemo<PieSlice[]>(() => {
    const slices: PieSlice[] = [];

    for (const a of state.savingsAccounts) {
      if (a.balance > 0) slices.push({ name: a.name, value: a.balance, group: 'Épargne Disponible' });
    }

    for (const e of state.envelopes.filter((e) => e.kind === 'entreprise')) {
      if (e.balance > 0) slices.push({ name: e.name, value: e.balance, group: 'Épargne Salariale' });
    }

    if (totals.investmentsTotal > 0) {
      slices.push({ name: 'Investissements', value: totals.investmentsTotal, group: 'Investissements' });
    }

    return slices;
  }, [state.savingsAccounts, state.envelopes, totals.investmentsTotal]);

  // Goal = savings planned in the budget for the year; the fixed goal of the settings only if the budget has none.
  const plan = useMemo(() => plannedSavings(state, year), [state, year]);
  const goal = plan.year > 0 ? plan.year : state.savingsGoal;
  const goalFromBudget = plan.year > 0;
  const goalPct = goal > 0 ? Math.min(100, (totals.ytdContribution / goal) * 100) : 0;

  const [showGoalDetail, setShowGoalDetail] = useState(false);
  const [showNetWorthDetail, setShowNetWorthDetail] = useState(false);
  const [showSavingsDetail, setShowSavingsDetail] = useState(false);
  const [showInvestDetail, setShowInvestDetail] = useState(false);
  const [showRealEstateDetail, setShowRealEstateDetail] = useState(false);

  const goalBreakdown = useMemo(() => {
    const matrixTotal = Object.values(state.savingsMatrix).reduce(
      (sum, months) => sum + Object.values(months).reduce((s, v) => s + (v ?? 0), 0),
      0,
    );
    const brokerDeposits = (state.brokerOrders ?? [])
      .filter((o) => (o.ticker === 'DCA' || o.ticker === 'DEPOT') && o.date.startsWith(String(year)))
      .reduce((s, o) => s + o.qty * o.price, 0);
    const savingsDeposits = (state.savingsDeposits ?? [])
      .filter((d) => d.date.startsWith(String(year)))
      .reduce((s, d) => s + d.amount, 0);
    return [
      { label: 'Versements épargne (matrice)', value: matrixTotal, color: 'bg-emerald-500' },
      { label: 'Apports courtage (DCA & dépôts)', value: brokerDeposits, color: 'bg-accent-blue' },
      { label: 'Dépôts livrets', value: savingsDeposits, color: 'bg-amber-500' },
    ];
  }, [state.savingsMatrix, state.brokerOrders, state.savingsDeposits, year]);

  const netWorthBreakdown = useMemo<BreakdownItem[]>(() => {
    return [
      { label: 'Épargne Disponible', value: totals.savingsTotal, color: 'bg-emerald-500', chips: [{ label: 'intérêts/an', value: eur0(totals.savingsInterest) }] },
      { label: 'Investissements', value: totals.investmentsTotal, color: 'bg-accent-blue', chips: [{ label: 'PV latente', value: `${totals.investPv >= 0 ? '+' : ''}${eur0(totals.investPv)}` }] },
      { label: 'Épargne Salariale', value: totals.employeeSavingsTotal, color: 'bg-purple-500' },
      { label: 'Immobilier (net)', value: totals.realEstateNet, color: 'bg-amber-500', chips: [{ label: 'brut', value: eur0(state.realEstateAssets.reduce((s, a) => s + a.estimatedValue, 0)) }, { label: 'crédit', value: eur0(state.realEstateAssets.reduce((s, a) => s + a.remainingCredit, 0)) }] },
    ].filter((i) => i.value > 0);
  }, [totals, state.realEstateAssets]);

  const savingsBreakdown = useMemo<BreakdownItem[]>(() => {
    return state.savingsAccounts.map((a, i) => {
      const eff = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
      const interest = (eff * a.rate) / 100;
      const colors = ['bg-emerald-500', 'bg-teal-500', 'bg-cyan-500', 'bg-green-500', 'bg-lime-500'];
      const chips: BreakdownChip[] = [
        { label: 'taux', value: `${qty(a.rate)}\u00a0%` },
        { label: 'intérêts/an', value: eur0(interest) },
      ];
      if (a.ceiling > 0) chips.push({ label: 'plafond', value: eur0(a.ceiling) });
      return {
        label: a.name,
        sublabel: a.ceiling > 0 ? `${fr(((a.balance / a.ceiling) * 100), 0)}\u00a0% du plafond utilisé` : undefined,
        value: a.balance,
        color: colors[i % colors.length],
        chips,
      };
    }).filter((i) => i.value > 0);
  }, [state.savingsAccounts]);

  const investBreakdown = useMemo<BreakdownItem[]>(() => {
    const byEnvelope = new Map<string, { name: string; kind: string; stocks: number; cash: number; cost: number; positions: number }>();
    for (const p of computePositions({ brokerOrders: state.brokerOrders, holdings: state.holdings })) {
      const envId = p.envelopeId || '_sans_enveloppe';
      const env = state.brokerEnvelopes.find((e) => e.id === envId);
      const name = env?.name ?? 'Sans enveloppe';
      const kind = env?.kind ?? '';
      const cur = byEnvelope.get(envId) ?? { name, kind, stocks: 0, cash: 0, cost: 0, positions: 0 };
      cur.stocks += p.value;
      cur.cost += p.cost;
      cur.positions += 1;
      byEnvelope.set(envId, cur);
    }
    for (const e of state.brokerEnvelopes ?? []) {
      const cur = byEnvelope.get(e.id) ?? { name: e.name, kind: e.kind, stocks: 0, cash: 0, cost: 0, positions: 0 };
      cur.cash = e.cash ?? 0;
      byEnvelope.set(e.id, cur);
    }
    const colors = ['bg-accent-blue', 'bg-indigo-500', 'bg-sky-500', 'bg-violet-500', 'bg-blue-500'];
    return Array.from(byEnvelope.entries()).map(([, info], i) => {
      const total = info.stocks + info.cash;
      const pv = info.stocks - info.cost;
      const pvPct = info.cost > 0 ? (pv / info.cost) * 100 : 0;
      const chips: BreakdownChip[] = [
        { label: 'actions', value: eur0(info.stocks) },
        { label: 'cash', value: eur0(info.cash) },
      ];
      if (info.cost > 0) {
        chips.push({ label: 'PV', value: `${pv >= 0 ? '+' : ''}${eur0(pv)}` });
        chips.push({ label: 'perf', value: `${pv >= 0 ? '+' : ''}${fr(pvPct, 1)}\u00a0%` });
      }
      if (info.positions > 0) chips.push({ label: 'positions', value: String(info.positions) });
      return {
        label: info.name,
        sublabel: info.kind || undefined,
        value: total,
        color: colors[i % colors.length],
        chips,
      };
    }).filter((i) => i.value > 0);
  }, [state.holdings, state.brokerOrders, state.brokerEnvelopes]);

  const realEstateBreakdown = useMemo<BreakdownItem[]>(() => {
    const colors = ['bg-amber-500', 'bg-orange-500', 'bg-yellow-500', 'bg-amber-600', 'bg-orange-600'];
    return state.realEstateAssets.map((a, i) => {
      const net = a.estimatedValue - a.remainingCredit;
      const netRent = a.monthlyRent - a.monthlyCharges;
      const yieldPct = a.estimatedValue > 0 && a.monthlyRent > 0
        ? ((a.monthlyRent * 12) / a.estimatedValue) * 100
        : 0;
      const chips: BreakdownChip[] = [
        { label: 'valeur', value: eur0(a.estimatedValue) },
        { label: 'crédit', value: eur0(a.remainingCredit) },
      ];
      if (netRent > 0) chips.push({ label: 'loyer net/mo', value: eur0(netRent) });
      if (yieldPct > 0) chips.push({ label: 'rendement', value: `${fr(yieldPct, 1)}\u00a0%` });
      return {
        label: a.name,
        sublabel: a.kind,
        value: net,
        color: colors[i % colors.length],
        chips,
      };
    }).filter((i) => i.value > 0);
  }, [state.realEstateAssets]);

  const nwSnapshots = useNetWorthSnapshots();
  const nwHistory = useMemo<NetWorthPoint[]>(
    () => nwSnapshots.map((r) => ({ date: r.date, value: r.total })),
    [nwSnapshots],
  );
  const nwLoading = false;

  const [nwRange, setNwRange] = useState<'1M' | '3M' | '6M' | '1Y' | 'ALL'>('ALL');

  const nwFiltered = useMemo(() => {
    if (nwRange === 'ALL' || nwHistory.length === 0) return nwHistory;
    const days = nwRange === '1M' ? 30 : nwRange === '3M' ? 90 : nwRange === '6M' ? 180 : 365;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return nwHistory.filter((p) => p.date >= cutoffStr);
  }, [nwHistory, nwRange]);

  const nwChange = useMemo(() => {
    if (nwFiltered.length < 2) return null;
    const first = nwFiltered[0].value;
    const last = nwFiltered[nwFiltered.length - 1].value;
    if (first === 0) return null;
    return ((last - first) / first) * 100;
  }, [nwFiltered]);

  const NW_RANGES: Array<'1M' | '3M' | '6M' | '1Y' | 'ALL'> = ['1M', '3M', '6M', '1Y', 'ALL'];

  return (
    <div className="space-y-5">
      {/* 5 KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
        {/* Net worth */}
        <button onClick={() => setShowNetWorthDetail(true)} className="card p-2.5 flex flex-col gap-1.5 text-left hover:border-brand/40 hover:bg-brand-glow/30 transition cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-glow border border-brand/30 shrink-0">
              <Wallet className="h-3.5 w-3.5 text-brand" />
            </div>
            <div className="min-w-0">
              <span className="label-cap block leading-tight">Patrimoine Net</span>
              <div className="num text-base font-bold text-ink mt-0.5">{eur0(totals.netWorth)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {totals.netWorth > 0 ? (
              <div className="h-1.5 flex-1 rounded-full overflow-hidden bg-bg-hover flex">
                {totals.savingsTotal > 0 && <div className="h-full bg-emerald-500" style={{ width: `${(totals.savingsTotal / totals.netWorth) * 100}%` }} />}
                {totals.investmentsTotal > 0 && <div className="h-full bg-accent-blue" style={{ width: `${(totals.investmentsTotal / totals.netWorth) * 100}%` }} />}
                {totals.employeeSavingsTotal > 0 && <div className="h-full bg-purple-500" style={{ width: `${(totals.employeeSavingsTotal / totals.netWorth) * 100}%` }} />}
                {totals.realEstateNet > 0 && <div className="h-full bg-amber-500" style={{ width: `${(totals.realEstateNet / totals.netWorth) * 100}%` }} />}
              </div>
            ) : (
              <div className="h-1.5 flex-1 rounded-full bg-bg-hover" />
            )}
            <span className="num text-[11px] font-semibold text-ink-muted shrink-0">100%</span>
          </div>
          <span className="num text-[11px] text-ink-faint h-4">4 composantes</span>
        </button>

        {/* Savings */}
        <button onClick={() => setShowSavingsDetail(true)} className="card p-2.5 flex flex-col gap-1.5 text-left hover:border-brand/40 hover:bg-brand-glow/30 transition cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/10 border border-emerald-500/30 shrink-0">
              <PiggyBank className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <span className="label-cap block leading-tight">Épargne Disponible</span>
              <div className="num text-base font-bold text-ink mt-0.5">{eur0(totals.savingsTotal)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-bg-hover overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: '100%' }} />
            </div>
            <span className="num text-[11px] font-semibold text-ink-muted shrink-0">
              {fr(totals.netWorth > 0 ? (totals.savingsTotal / totals.netWorth) * 100 : 0, 0)}&nbsp;%
            </span>
          </div>
          <span className="num text-[11px] text-ink-faint h-4">Intérêts/an {eur0(totals.savingsInterest)}</span>
        </button>

        {/* Investments */}
        <button onClick={() => setShowInvestDetail(true)} className="card p-2.5 flex flex-col gap-1.5 text-left hover:border-brand/40 hover:bg-brand-glow/30 transition cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent-blue/10 border border-accent-blue/30 shrink-0">
              <TrendingUp className="h-3.5 w-3.5 text-accent-blue" />
            </div>
            <div className="min-w-0">
              <span className="label-cap block leading-tight">Investissements</span>
              <div className="num text-base font-bold text-ink mt-0.5">{eur0(totals.investmentsTotal)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-bg-hover overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${totals.investPv >= 0 ? 'bg-accent-blue' : 'bg-accent-red'}`}
                style={{ width: `${Math.min(100, Math.abs(totals.investPvPct))}%` }}
              />
            </div>
            <span className={`num text-[11px] font-semibold shrink-0 ${totals.investPv >= 0 ? 'text-brand' : 'text-accent-red'}`}>
              {totals.investPvPct >= 0 ? '+' : ''}{fr(totals.investPvPct, 1)}&nbsp;%
            </span>
          </div>
          <span className="num text-[11px] text-ink-faint h-4 flex items-center gap-0.5">
            {totals.investPv >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
            {totals.investPv >= 0 ? '+' : ''}{eur0(totals.investPv)}
          </span>
        </button>

        {/* Real estate */}
        <button onClick={() => setShowRealEstateDetail(true)} className="card p-2.5 flex flex-col gap-1.5 text-left hover:border-brand/40 hover:bg-brand-glow/30 transition cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-amber-500/10 border border-amber-500/30 shrink-0">
              <Home className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <div className="min-w-0">
              <span className="label-cap block leading-tight">Immobilier</span>
              <div className="num text-base font-bold text-ink mt-0.5">{eur0(totals.realEstateNet)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-bg-hover overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-500"
                style={{ width: totals.netWorth > 0 ? `${(totals.realEstateNet / totals.netWorth) * 100}%` : '0%' }}
              />
            </div>
            <span className="num text-[11px] font-semibold text-ink-muted shrink-0">
              {fr(totals.netWorth > 0 ? (totals.realEstateNet / totals.netWorth) * 100 : 0, 0)}&nbsp;%
            </span>
          </div>
          <span className="num text-[11px] text-ink-faint h-4">
            {state.realEstateAssets.length} bien{state.realEstateAssets.length > 1 ? 's' : ''}
          </span>
        </button>

        {/* Goal */}
        <button onClick={() => setShowGoalDetail(true)} className="card p-2.5 flex flex-col gap-1.5 text-left hover:border-brand/40 hover:bg-brand-glow/30 transition cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-purple-500/10 border border-purple-500/30 shrink-0">
              <Target className="h-3.5 w-3.5 text-purple-400" />
            </div>
            <div className="min-w-0">
              <span className="label-cap block leading-tight">Objectif Annuel</span>
              <div className="num text-base font-bold text-ink mt-0.5">{eur0(totals.ytdContribution)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-bg-hover overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent-blue to-brand transition-all duration-500"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <span className={`num text-[11px] font-semibold shrink-0 ${goalPct >= 100 ? 'text-brand' : 'text-ink-muted'}`}>
              {fr(goalPct, 0)}&nbsp;%
            </span>
          </div>
          <span className="num text-[11px] text-ink-faint h-4 truncate">
            {goalFromBudget ? (plan.toDate < goal ? <>{eur0(plan.toDate)} prévus à date</> : <>sur {eur0(goal)} prévus au budget</>) : <>sur {eur0(goal)}</>}
          </span>
        </button>
      </div>

      {/* Goal detail modal */}
      <KpiDetailModal
        open={showGoalDetail}
        onClose={() => setShowGoalDetail(false)}
        title={`Détail de l'Objectif ${year}`}
        icon={<Target className="h-4.5 w-4.5 text-purple-400" />}
        total={totals.ytdContribution}
        totalLabel="Versé cette année"
        breakdownTitle="Grâce à quoi ?"
        breakdown={goalBreakdown}
        footer={
          <>
            <div className="rounded-xl border border-line-soft bg-bg-panel p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-ink-faint">Progression</span>
                <span className={`num text-sm font-bold ${goalPct >= 100 ? 'text-brand' : 'text-ink'}`}>{fr(goalPct, 0)}&nbsp;%</span>
              </div>
              <div className="h-2.5 rounded-full bg-bg-hover overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-accent-blue to-brand transition-all duration-500" style={{ width: `${goalPct}%` }} />
              </div>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="num text-ink-faint">{eur0(totals.ytdContribution)} versés</span>
                <span className="num text-ink-faint">{goalFromBudget ? 'Prévu au budget' : 'Objectif'} : {eur0(goal)}</span>
              </div>
              {goalFromBudget && (
                <div className="flex items-center justify-between mt-1 text-xs">
                  <span className="num text-ink-faint">Prévu à fin {MONTHS_FR[Math.max(0, plan.monthsElapsed - 1)]} : {eur0(plan.toDate)}</span>
                  <span className={`num font-semibold ${totals.ytdContribution >= plan.toDate ? 'text-brand' : 'text-accent-amber'}`}>
                    {totals.ytdContribution >= plan.toDate ? 'En avance de ' : 'En retard de '}{eur0(Math.abs(totals.ytdContribution - plan.toDate))}
                  </span>
                </div>
              )}
            </div>
            <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Total versé cette année</span>
              <span className="num text-base font-bold text-brand">{eur0(totals.ytdContribution)}</span>
            </div>
            {goalPct < 100 && goal > 0 && (
              <div className="rounded-lg bg-brand-glow/40 border border-brand/20 px-3 py-2.5 text-center">
                <span className="text-sm text-ink">Il reste </span>
                <span className="num text-sm font-bold text-brand">{eur0(goal - totals.ytdContribution)}</span>
                <span className="text-sm text-ink"> pour atteindre votre objectif</span>
              </div>
            )}
            {goalPct >= 100 && goal > 0 && (
              <div className="rounded-lg bg-brand-glow/40 border border-brand/20 px-3 py-2.5 text-center">
                <span className="text-sm font-bold text-brand">Objectif atteint, bravo !</span>
              </div>
            )}
          </>
        }
      />

      {/* Net worth detail modal */}
      <KpiDetailModal
        open={showNetWorthDetail}
        onClose={() => setShowNetWorthDetail(false)}
        title="Détail du Patrimoine Net"
        icon={<Wallet className="h-4.5 w-4.5 text-brand" />}
        total={totals.netWorth}
        totalLabel="Patrimoine net total"
        breakdownTitle="Composé de quoi ?"
        breakdown={netWorthBreakdown}
        footer={
          <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Patrimoine net total</span>
            <span className="num text-base font-bold text-brand">{eur0(totals.netWorth)}</span>
          </div>
        }
      />

      {/* Savings detail modal */}
      <KpiDetailModal
        open={showSavingsDetail}
        onClose={() => setShowSavingsDetail(false)}
        title="Détail de l'Épargne Disponible"
        icon={<PiggyBank className="h-4.5 w-4.5 text-emerald-400" />}
        total={totals.savingsTotal}
        totalLabel="Total épargne disponible"
        breakdownTitle="Par livret"
        breakdown={savingsBreakdown}
        footer={
          <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Intérêts annuels estimés</span>
            <span className="num text-base font-bold text-brand">{eur0(totals.savingsInterest)}</span>
          </div>
        }
      />

      {/* Investments detail modal */}
      <KpiDetailModal
        open={showInvestDetail}
        onClose={() => setShowInvestDetail(false)}
        title="Détail des Investissements"
        icon={<TrendingUp className="h-4.5 w-4.5 text-accent-blue" />}
        total={totals.investmentsTotal}
        totalLabel="Valeur totale investie"
        breakdownTitle="Par enveloppe"
        breakdown={investBreakdown}
        footer={
          <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Plus/Moins-value latente</span>
            <span className={`num text-base font-bold ${totals.investPv >= 0 ? 'text-brand' : 'text-accent-red'}`}>
              {totals.investPv >= 0 ? '+' : ''}{eur0(totals.investPv)} ({totals.investPvPct >= 0 ? '+' : ''}{fr(totals.investPvPct, 1)}&nbsp;%)
            </span>
          </div>
        }
      />

      {/* Real estate detail modal */}
      <KpiDetailModal
        open={showRealEstateDetail}
        onClose={() => setShowRealEstateDetail(false)}
        title="Détail de l'Immobilier"
        icon={<Home className="h-4.5 w-4.5 text-amber-500" />}
        total={totals.realEstateNet}
        totalLabel="Patrimoine immobilier net"
        breakdownTitle="Par bien"
        breakdown={realEstateBreakdown}
        footer={
          <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Patrimoine immobilier net</span>
            <span className="num text-base font-bold text-brand">{eur0(totals.realEstateNet)}</span>
          </div>
        }
      />

      {/* Répartition first, then Évolution below */}
      <div className="flex flex-col gap-4">
      {/* Pie chart */}
      <Panel
        title="Répartition du patrimoine"
        subtitle="Détail par produit — hors immobilier"
        bodyClass="p-4"
        right={
          pieData.length > 0 ? (
            <div className="text-right shrink-0">
              <p className="text-xs text-ink-faint leading-tight">Total financier</p>
              <p className="num text-lg font-bold text-ink leading-tight">{eur0(pieData.reduce((s, d) => s + d.value, 0))}</p>
            </div>
          ) : undefined
        }
      >
        {pieData.length === 0 ? (
          <div className="h-[280px] grid place-items-center text-ink-faint text-sm">
            Aucune donnée à afficher.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-3 items-stretch h-[280px]">
            {/* Chart */}
            <div className="xl:col-span-2 flex items-center justify-center h-full">
              <div className="w-full h-full text-ink min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke={cc.pieStroke}
                      strokeWidth={2}
                      label={renderSliceLabel}
                      labelLine={false}
                    >
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke={cc.pieStroke} strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: cc.bg, border: `1px solid ${cc.border}`, borderRadius: 8, fontSize: 12, color: cc.text }}
                      formatter={(v, n) => [eur0(Number(v)), String(n)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Breakdown */}
            <div className="xl:col-span-3 space-y-1.5 h-full overflow-y-auto pr-1">
              {(() => {
                const groups = Array.from(new Set(pieData.map((d) => d.group)));
                const total = pieData.reduce((s, x) => s + x.value, 0) || 1;
                return groups.map((g) => {
                  const groupSlices = pieData.filter((d) => d.group === g);
                  const groupTotal = groupSlices.reduce((s, x) => s + x.value, 0);
                  const groupPct = (groupTotal / total) * 100;
                  return (
                    <div key={g} className="rounded-lg border border-line-soft overflow-hidden">
                      <div className="flex items-center justify-between px-2.5 py-1 min-h-[28px] bg-bg-hover">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink">{g}</span>
                        <div className="flex items-center gap-2">
                          <span className="num text-[11px] font-semibold text-ink-muted">{eur0(groupTotal)}</span>
                          <span className="num text-[11px] text-ink-faint">{fr(groupPct, 1)}&nbsp;%</span>
                        </div>
                      </div>
                      <div className="divide-y divide-line-soft">
                        {groupSlices.map((d) => {
                          const idx = pieData.indexOf(d);
                          const pctVal = (d.value / total) * 100;
                          return (
                            <div key={d.name} className="flex items-center gap-2 px-2.5 py-1 min-h-[28px]">
                              <span className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/10" style={{ background: PIE_COLORS[idx % PIE_COLORS.length] }} />
                              <span className="text-xs text-ink flex-1 truncate min-w-0">{d.name}</span>
                              <span className="num text-xs font-semibold text-ink shrink-0 text-right">{eur0(d.value)}</span>
                              <span className="num text-[11px] text-ink-faint shrink-0 w-12 text-right">{fr(pctVal, 1)}&nbsp;%</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </Panel>

      <Panel
        title="Évolution du Patrimoine"
        subtitle="Suivi de votre patrimoine net dans le temps"
        bodyClass="p-4"
        right={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-md border border-line-soft p-0.5">
              {NW_RANGES.map((r) => (
                <button
                  key={r}
                  onClick={() => setNwRange(r)}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition ${nwRange === r ? 'bg-brand/15 text-brand' : 'text-ink-faint hover:text-ink'}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {nwLoading ? (
          <div className="flex items-center justify-center h-[240px] text-ink-faint text-sm">
            Chargement de l'historique…
          </div>
        ) : nwHistory.length === 0 ? (
          <div className="flex items-center justify-center h-[240px] text-ink-faint text-sm text-center">
            Pas encore d'historique. Le premier snapshot automatique sera enregistré à 18h.
          </div>
        ) : nwFiltered.length < 2 ? (
          <div className="flex items-center justify-center h-[240px] text-ink-faint text-sm text-center">
            Pas assez de données sur cette période. Essayez une durée plus longue.
          </div>
        ) : (
          <>
            {nwChange != null && (
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xs text-ink-faint">Évolution {nwRange === 'ALL' ? 'totale' : nwRange}</span>
                <span className={`text-sm font-bold ${nwChange >= 0 ? 'text-success' : 'text-accent-red'}`}>
                  {nwChange >= 0 ? '+' : ''}{fr(nwChange, 2)}&nbsp;%
                </span>
                <span className="text-xs text-ink-faint">·</span>
                <span className="num text-xs text-ink-faint">
                  {eur0(nwFiltered[0].value)} → {eur0(nwFiltered[nwFiltered.length - 1].value)}
                </span>
              </div>
            )}
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={nwFiltered} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="nwGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={cc.brand} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={cc.brand} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={cc.grid} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: cc.text, fontSize: 11 }}
                    tickFormatter={(d: string) => d.slice(5)}
                    minTickGap={30}
                  />
                  <YAxis
                    tick={{ fill: cc.text, fontSize: 11 }}
                    tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                    domain={['dataMin - 1000', 'dataMax + 1000']}
                  />
                  <Tooltip
                    contentStyle={{ background: cc.bg, border: `1px solid ${cc.grid}`, borderRadius: 8, fontSize: 12, color: cc.text }}
                    labelStyle={{ color: cc.text }}
                    formatter={(v) => [eur0(Number(v)), 'Patrimoine net']}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={cc.brand}
                    strokeWidth={2.5}
                    fill="url(#nwGradient)"
                    dot={false}
                    name="Patrimoine net"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Panel>
      </div>
    </div>
  );
}
