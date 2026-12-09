import { useMemo, useState, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { PiggyBank, Coins, Landmark, Plus, Trash2, TrendingUp, X, ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import type { AppState, SavingsAccount, SavingsDeposit } from '@/types';
import { eur0, uid } from '@/format';
import { Panel } from '@/components/ui';
import { useChartColors } from '@/theme';
import { useLocalStorage } from '@/useLocalStorage';

interface SavPoint {
  date: string;
  value: number;
}

const SAV_RANGES = ['1M', '3M', '6M', '1A', 'ALL'] as const;
type SavRange = typeof SAV_RANGES[number];

function monthKey(): string {
  return new Date().toISOString().slice(0, 7) + '-01';
}

export default function Savings({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [showCustom, setShowCustom] = useState(false);
  const [customForm, setCustomForm] = useState({ name: '', rate: '', ceiling: '', balance: '' });
  const [depositTarget, setDepositTarget] = useState<SavingsAccount | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [withdrawTarget, setWithdrawTarget] = useState<SavingsAccount | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [showDeposits, setShowDeposits] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavingsAccount | null>(null);

  const totalDispo = useMemo(
    () => state.savingsAccounts.reduce((s, a) => s + a.balance, 0),
    [state.savingsAccounts],
  );

  const totalInterest = useMemo(
    () =>
      state.savingsAccounts.reduce((sum, a) => {
        const effective = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
        return sum + (effective * a.rate) / 100;
      }, 0),
    [state.savingsAccounts],
  );

  const avgYield = useMemo(
    () => (totalDispo > 0 ? (totalInterest / totalDispo) * 100 : 0),
    [totalDispo, totalInterest],
  );

  const addCustom = () => {
    const rate = Number(customForm.rate);
    const ceiling = Number(customForm.ceiling);
    if (!customForm.name.trim() || !rate) return;
    const balance = Math.max(0, Number(customForm.balance) || 0);
    const account: SavingsAccount = {
      id: uid(),
      name: customForm.name.trim(),
      rate,
      ceiling: ceiling || 0,
      balance,
      isPreset: false,
    };
    set((p) => ({ ...p, savingsAccounts: [...p.savingsAccounts, account] }));
    setCustomForm({ name: '', rate: '', ceiling: '', balance: '' });
    setShowCustom(false);
  };

  const updateBalance = (id: string, raw: string) => {
    const v = raw === '' ? 0 : Math.max(0, Number(raw));
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) =>
        a.id === id ? { ...a, balance: v } : a
      ),
    }));
  };

  const updateCustomField = (id: string, field: 'name' | 'rate' | 'ceiling', raw: string) => {
    const v = field === 'name' ? raw : raw === '' ? 0 : Math.max(0, Number(raw));
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) =>
        a.id === id ? { ...a, [field]: v } : a
      ),
    }));
  };

  const delAccount = (id: string) =>
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.filter((a) => a.id !== id),
      savingsDeposits: (p.savingsDeposits ?? []).filter((d) => d.accountId !== id),
    }));

  const submitDeposit = () => {
    if (!depositTarget || !depositAmount) return;
    const amount = Math.max(0, Number(depositAmount));
    if (amount <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const dep: SavingsDeposit = { id: uid(), date: today, accountId: depositTarget.id, amount };
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) =>
        a.id === depositTarget.id ? { ...a, balance: a.balance + amount } : a,
      ),
      savingsDeposits: [...(p.savingsDeposits ?? []), dep].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    setDepositTarget(null);
    setDepositAmount('');
  };

  const submitWithdraw = () => {
    if (!withdrawTarget || !withdrawAmount) return;
    const amount = Math.max(0, Number(withdrawAmount));
    if (amount <= 0) return;
    const actualAmount = Math.min(amount, withdrawTarget.balance);
    if (actualAmount <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const dep: SavingsDeposit = { id: uid(), date: today, accountId: withdrawTarget.id, amount: -actualAmount };
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) =>
        a.id === withdrawTarget.id ? { ...a, balance: Math.max(0, a.balance - actualAmount) } : a,
      ),
      savingsDeposits: [...(p.savingsDeposits ?? []), dep].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    setWithdrawTarget(null);
    setWithdrawAmount('');
  };

  const delDeposit = (id: string) => {
    const dep = state.savingsDeposits.find((d) => d.id === id);
    if (!dep) return;
    set((p) => ({
      ...p,
      savingsAccounts: p.savingsAccounts.map((a) =>
        a.id === dep.accountId ? { ...a, balance: Math.max(0, a.balance - dep.amount) } : a,
      ),
      savingsDeposits: (p.savingsDeposits ?? []).filter((d) => d.id !== id),
    }));
  };

  const yearDeposits = (state.savingsDeposits ?? []).filter((d) => d.date.startsWith(String(state.year)));
  const yearDepositsTotal = yearDeposits.reduce((s, d) => s + d.amount, 0);

  const cc = useChartColors();
  const [savHistory, setSavHistory] = useLocalStorage<SavPoint[]>('savings-history-v1', []);
  const [savRange, setSavRange] = useState<SavRange>('ALL');

  useEffect(() => {
    const mk = monthKey();
    setSavHistory((prev) => {
      const idx = prev.findIndex((p) => p.date === mk);
      if (idx >= 0) {
        if (prev[idx].value === totalDispo) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], value: totalDispo };
        return next;
      }
      return [...prev, { date: mk, value: totalDispo }].sort((a, b) => a.date.localeCompare(b.date));
    });
  }, [totalDispo, setSavHistory]);

  const savFiltered = useMemo(() => {
    if (savRange === 'ALL' || savHistory.length === 0) return savHistory;
    const days = savRange === '1M' ? 30 : savRange === '3M' ? 90 : savRange === '6M' ? 180 : 365;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return savHistory.filter((p) => p.date >= cutoffStr);
  }, [savHistory, savRange]);

  const savChange = useMemo(() => {
    if (savFiltered.length < 2) return null;
    const first = savFiltered[0].value;
    const last = savFiltered[savFiltered.length - 1].value;
    if (first === 0) return null;
    return ((last - first) / first) * 100;
  }, [savFiltered]);

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-glow border border-brand/30 shrink-0">
            <PiggyBank className="h-5 w-5 text-brand" />
          </div>
          <div>
            <span className="label-cap">Total Épargne Disponible</span>
            <div className="num text-2xl font-bold text-ink mt-0.5">{eur0(totalDispo)}</div>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent-blue/10 border border-accent-blue/30 shrink-0">
            <Coins className="h-5 w-5 text-accent-blue" />
          </div>
          <div>
            <span className="label-cap">Intérêts Annuels Estimés</span>
            <div className="num text-2xl font-bold text-accent-blue mt-0.5">{eur0(totalInterest)}</div>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-success/10 border border-success/30 shrink-0">
            <TrendingUp className="h-5 w-5 text-success" />
          </div>
          <div>
            <span className="label-cap">Rendement Total</span>
            <div className="num text-2xl font-bold text-success mt-0.5">{avgYield.toFixed(2)}<span className="text-base font-semibold ml-0.5">%</span></div>
          </div>
        </div>
      </div>

      {/* Accounts table */}
      <Panel
        title="Comptes d'épargne"
        subtitle={`${state.savingsAccounts.length} compte(s)`}
        right={
          <button onClick={() => setShowCustom(true)} className="btn-primary text-sm">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Ajouter un compte</span>
            <span className="sm:hidden">Ajouter</span>
          </button>
        }
        bodyClass="p-0"
      >
        {state.savingsAccounts.length === 0 ? (
          <div className="px-5 py-12 text-center text-ink-faint text-sm">
            Aucun compte. Cliquez sur "Ajouter un compte" pour commencer.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-ink-faint border-b border-line-soft">
                  <th className="text-left font-semibold uppercase text-[11px] tracking-wider px-5 py-2.5">Livret</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Taux</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Solde</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Intérêts / An</th>
                  <th className="px-5 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {state.savingsAccounts.map((a) => {
                  const effective = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
                  const interest = (effective * a.rate) / 100;
                  const overCeiling = a.ceiling > 0 && a.balance > a.ceiling;
                  const fillPct = a.ceiling > 0 ? (a.balance / a.ceiling) * 100 : 0;
                  return (
                    <tr key={a.id} className="border-b border-line-soft hover:bg-bg-hover transition group">
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-2">
                          <Landmark className="h-4 w-4 text-ink-faint shrink-0" />
                          {a.isPreset ? (
                            <span className="text-sm font-medium text-ink">{a.name}</span>
                          ) : (
                            <input
                              type="text"
                              value={a.name}
                              onChange={(e) => updateCustomField(a.id, 'name', e.target.value)}
                              className="w-full rounded-md bg-bg-input border border-line-soft px-2 py-1 text-sm text-ink outline-none focus:border-brand"
                            />
                          )}

                        </div>
                      </td>
                      <td className="num py-2.5 text-right text-ink-muted">
                        <div className="relative inline-flex items-center">
                          <input
                            type="number"
                            step="0.01"
                            value={a.rate || ''}
                            onChange={(e) => updateCustomField(a.id, 'rate', e.target.value)}
                            className="num w-20 rounded-md bg-bg-input border border-line-soft pl-2 pr-6 py-1 text-right text-ink-muted outline-none focus:border-brand text-sm"
                            placeholder="0"
                          />
                          <span className="pointer-events-none absolute right-2 text-xs text-ink-faint">%</span>
                        </div>
                      </td>
                      <td className="py-2.5 text-right align-top">
                        <div className="flex flex-col items-end gap-1">
                          <span className="num text-right text-ink font-semibold tabular-nums">
                            {eur0(a.balance)}
                          </span>
                          {a.ceiling > 0 && (
                            <div className="w-28">
                              <div className="h-1 w-full bg-gray-800 rounded">
                                <div
                                  className={`h-full rounded ${fillPct >= 95 ? 'bg-red-500' : 'bg-emerald-500'}`}
                                  style={{ width: `${Math.min(fillPct, 100)}%` }}
                                />
                              </div>
                              <span className="block text-right text-[10px] text-ink-faint/60 mt-0.5">{fillPct.toFixed(0)}%</span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="num py-2.5 text-right font-semibold text-brand whitespace-nowrap">
                        {eur0(interest)}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => { setDepositTarget(a); setDepositAmount(''); }}
                            className="btn-ghost text-xs px-2.5 py-1 text-brand hover:bg-brand/10 border border-brand/20"
                            title="Déposer de l'argent"
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                            <span className="ml-1">Déposer</span>
                          </button>
                          <button
                            onClick={() => { setWithdrawTarget(a); setWithdrawAmount(''); }}
                            className="btn-ghost text-xs px-2.5 py-1 text-accent-amber hover:bg-accent-amber/10 border border-accent-amber/20"
                            title="Retirer de l'argent"
                            disabled={a.balance <= 0}
                          >
                            <ArrowUpFromLine className="h-3.5 w-3.5" />
                            <span className="ml-1">Retirer</span>
                          </button>
                          <button
                            onClick={() => setDeleteTarget(a)}
                            className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                            title="Supprimer ce compte"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line-strong bg-bg-panel">
                  <td colSpan={3} className="px-5 py-3 font-semibold text-ink-muted uppercase text-[11px] tracking-wider">Total</td>
                  <td className="num py-3 text-right font-bold text-brand whitespace-nowrap">{eur0(totalInterest)}</td>
                  <td className="px-5"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      {/* Deposit modal */}
      {depositTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setDepositTarget(null)}>
          <div className="w-full max-w-md rounded-xl border border-line bg-bg-panel shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
              <h3 className="text-sm font-semibold text-ink">Déposer sur « {depositTarget.name} »</h3>
              <button onClick={() => setDepositTarget(null)} className="text-ink-faint hover:text-ink transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-lg bg-bg-hover px-3 py-2 text-xs text-ink-muted">
                Solde actuel : <span className="num font-semibold text-ink">{eur0(depositTarget.balance)}</span>
                {depositTarget.ceiling > 0 && (
                  <span className="text-ink-faint"> · Plafond : {eur0(depositTarget.ceiling)}</span>
                )}
              </div>
              <label className="block">
                <span className="label-cap block mb-1.5">Montant du dépôt (€)</span>
                <input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="0"
                  className="input-base w-full text-right num"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter') submitDeposit(); }}
                />
              </label>
              <p className="text-xs text-ink-faint">Ce dépôt sera comptabilisé dans votre objectif d'épargne annuel.</p>
            </div>
            <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3.5">
              <button onClick={() => setDepositTarget(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitDeposit} className="btn-primary">
                <ArrowDownToLine className="h-4 w-4" /> Déposer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Withdraw modal */}
      {withdrawTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setWithdrawTarget(null)}>
          <div className="w-full max-w-md rounded-xl border border-line bg-bg-panel shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
              <h3 className="text-sm font-semibold text-ink">Retirer de « {withdrawTarget.name} »</h3>
              <button onClick={() => setWithdrawTarget(null)} className="text-ink-faint hover:text-ink transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-lg bg-bg-hover px-3 py-2 text-xs text-ink-muted">
                Solde actuel : <span className="num font-semibold text-ink">{eur0(withdrawTarget.balance)}</span>
              </div>
              <label className="block">
                <span className="label-cap block mb-1.5">Montant du retrait (€)</span>
                <input
                  type="number"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="0"
                  className="input-base w-full text-right num"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter') submitWithdraw(); }}
                />
              </label>
              {withdrawAmount && Number(withdrawAmount) > withdrawTarget.balance && (
                <p className="text-xs text-accent-amber">
                  Le montant demandé dépasse le solde. Seul {eur0(withdrawTarget.balance)} sera retiré.
                </p>
              )}
              <p className="text-xs text-ink-faint">Ce retrait sera enregistré dans l'historique des mouvements.</p>
            </div>
            <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3.5">
              <button onClick={() => setWithdrawTarget(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitWithdraw} className="btn-primary bg-accent-amber border-accent-amber hover:bg-accent-amber/90">
                <ArrowUpFromLine className="h-4 w-4" /> Retirer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setDeleteTarget(null)}>
          <div className="w-full max-w-sm rounded-xl border border-line bg-bg-panel shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
              <h3 className="text-sm font-semibold text-ink">Supprimer le compte</h3>
              <button onClick={() => setDeleteTarget(null)} className="text-ink-faint hover:text-ink transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-2">
              <p className="text-sm text-ink">
                Voulez-vous vraiment supprimer « <span className="font-semibold">{deleteTarget.name}</span> » ?
              </p>
              <p className="text-xs text-ink-faint">
                Solde actuel : <span className="num font-semibold text-ink">{eur0(deleteTarget.balance)}</span>. Cette action supprimera aussi l'historique des dépôts liés à ce compte.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3.5">
              <button onClick={() => setDeleteTarget(null)} className="btn-ghost">Annuler</button>
              <button
                onClick={() => { delAccount(deleteTarget.id); setDeleteTarget(null); }}
                className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90"
              >
                <Trash2 className="h-4 w-4" /> Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom account modal */}
      {showCustom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowCustom(false)}>
          <div className="w-full max-w-md rounded-xl border border-line bg-bg-panel shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
              <h3 className="text-sm font-semibold text-ink">Nouveau compte personnalisé</h3>
              <button onClick={() => setShowCustom(false)} className="text-ink-faint hover:text-ink transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <label className="block">
                <span className="label-cap block mb-1.5">Nom du compte</span>
                <input
                  type="text"
                  value={customForm.name}
                  onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
                  placeholder="Ex: Livret X"
                  className="input-base w-full"
                  autoFocus
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1.5">Taux (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={customForm.rate}
                    onChange={(e) => setCustomForm({ ...customForm, rate: e.target.value })}
                    placeholder="0.00"
                    className="input-base w-full text-right num"
                  />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Plafond (€)</span>
                  <input
                    type="number"
                    value={customForm.ceiling}
                    onChange={(e) => setCustomForm({ ...customForm, ceiling: e.target.value })}
                    placeholder="0"
                    className="input-base w-full text-right num"
                  />
                </label>
              </div>
              <label className="block">
                <span className="label-cap block mb-1.5">Solde initial (€)</span>
                <input
                  type="number"
                  step="0.01"
                  value={customForm.balance}
                  onChange={(e) => setCustomForm({ ...customForm, balance: e.target.value })}
                  placeholder="0"
                  className="input-base w-full text-right num"
                />
                <span className="block mt-1 text-[11px] text-ink-faint">Renseignez le solde actuel si le livret existe déjà.</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3.5">
              <button onClick={() => setShowCustom(false)} className="btn-ghost">Annuler</button>
              <button onClick={addCustom} className="btn-primary">
                <Plus className="h-4 w-4" /> Créer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Savings deposits log */}
      {yearDeposits.length > 0 && (
        <Panel
          title="Dépôts de l'année"
          subtitle={`${yearDeposits.length} dépôt(s) · ${eur0(yearDepositsTotal)}`}
          right={
            <button onClick={() => setShowDeposits((s) => !s)} className="btn-ghost text-xs">
              {showDeposits ? 'Réduire' : 'Voir tout'}
            </button>
          }
          bodyClass="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-ink-faint border-b border-line-soft">
                  <th className="text-left font-semibold uppercase text-[11px] tracking-wider px-5 py-2.5">Date</th>
                  <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5">Compte</th>
                  <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5">Montant</th>
                  <th className="px-5 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {(showDeposits ? yearDeposits : yearDeposits.slice(0, 5)).map((d) => {
                  const acc = state.savingsAccounts.find((a) => a.id === d.accountId);
                  return (
                    <tr key={d.id} className="border-b border-line-soft hover:bg-bg-hover transition group">
                      <td className="px-5 py-2.5 text-ink-muted whitespace-nowrap">{d.date}</td>
                      <td className="py-2.5 text-ink">{acc?.name ?? 'Compte supprimé'}</td>
                      <td className={`num py-2.5 text-right font-semibold ${d.amount >= 0 ? 'text-brand' : 'text-accent-amber'}`}>{d.amount >= 0 ? '+' : ''}{eur0(d.amount)}</td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          onClick={() => delDeposit(d.id)}
                          className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Savings history chart */}
      <Panel
        title="Évolution de l'Épargne Disponible"
        subtitle="Historique cumulé de tous vos comptes d'épargne"
        bodyClass="p-4"
        right={
          <div className="flex items-center gap-0.5 rounded-md border border-line-soft p-0.5">
            {SAV_RANGES.map((r) => (
              <button
                key={r}
                onClick={() => setSavRange(r)}
                className={`px-2 py-0.5 text-xs font-medium rounded transition ${savRange === r ? 'bg-brand/15 text-brand' : 'text-ink-faint hover:text-ink'}`}
              >
                {r}
              </button>
            ))}
          </div>
        }
      >
        {savHistory.length === 0 ? (
          <div className="flex items-center justify-center h-[240px] text-ink-faint text-sm text-center">
            Pas encore d'historique. La courbe se remplit automatiquement au fil des mois.
          </div>
        ) : savFiltered.length < 2 ? (
          <div className="flex items-center justify-center h-[240px] text-ink-faint text-sm text-center">
            Pas assez de données sur cette période. Essayez une durée plus longue.
          </div>
        ) : (
          <>
            {savChange != null && (
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xs text-ink-faint">Évolution {savRange === 'ALL' ? 'totale' : savRange}</span>
                <span className={`text-sm font-bold ${savChange >= 0 ? 'text-success' : 'text-accent-red'}`}>
                  {savChange >= 0 ? '+' : ''}{savChange.toFixed(2)}%
                </span>
                <span className="text-xs text-ink-faint">·</span>
                <span className="num text-xs text-ink-faint">
                  {eur0(savFiltered[0].value)} → {eur0(savFiltered[savFiltered.length - 1].value)}
                </span>
              </div>
            )}
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={savFiltered} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="savGradient" x1="0" y1="0" x2="0" y2="1">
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
                    formatter={(v) => [eur0(Number(v)), 'Épargne disponible']}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={cc.brand}
                    strokeWidth={2.5}
                    fill="url(#savGradient)"
                    dot={false}
                    name="Épargne disponible"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
