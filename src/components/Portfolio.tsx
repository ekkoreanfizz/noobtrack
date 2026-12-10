import MissingQuotes from '@/components/MissingQuotes';
import { offerUndo } from '@/undo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFundAutoFetch } from '@/fundFetch';
import { RefreshCw, CalendarClock } from 'lucide-react';
import type { AppState, BrokerEnvelope, BrokerOrder, OrderSide } from '@/types';

/** "0,5" → 0.5; empty or invalid → 0. */
import { eur, eur0, uid, fr, plural } from '@/format';
import { Modal } from '@/components/ui';
import DcaSection from '@/components/portfolio/DcaSection';
import History from '@/components/portfolio/History';
import Breakdowns from '@/components/portfolio/Breakdowns';
import { isWithdrawal } from '@/components/portfolio/orders';
import { runDueSchedules } from '@/dcaRun';
import { useOrderForm } from '@/components/portfolio/useOrderForm';
import OrderPanel from '@/components/portfolio/OrderPanel';
import AccountView from '@/components/portfolio/AccountView';
import { useLineEdits } from '@/components/portfolio/useLineEdits';
import NewAccountForm from '@/components/portfolio/NewAccountForm';





import { type DividendTarget } from '@/components/Dividends';
import { computePositions, orderCashDelta, type ComputedPosition } from '@/positions';
import { draftOf } from '@/exposure';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import { cashEur, envFxRate, usdFmt } from '@/fx';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';



/** "il y a 12 min", "il y a 3 h", "hier à 18:05"… */
function sinceText(at: number): string {
  const min = Math.round((Date.now() - at) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  if (min < 24 * 60) return `il y a ${Math.round(min / 60)} h`;
  const d = new Date(at);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  const hour = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return days === 1 ? `hier à ${hour}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${hour}`;
}

export default function Portfolio({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  // Country under the mouse, on the map or in the list next to it: both light it up.
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{ ok: number; fail: number; missing: string[]; at: number } | null>(null);
  const [showAddOrderInEnv, setShowAddOrderInEnv] = useState(false);
  const orderModalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showAddOrderInEnv && orderModalRef.current) {
      orderModalRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showAddOrderInEnv]);
  const [priceFetch, setPriceFetch] = useState<{ loading: boolean; status: string | null; ok: boolean }>({ loading: false, status: null, ok: false });
  const [envToDelete, setEnvToDelete] = useState<BrokerEnvelope | null>(null);
  const [showCashPrompt, setShowCashPrompt] = useState<{ envelopeId: string; mode: 'deposit' | 'withdraw' } | null>(null);
  const [cashPromptAmount, setCashPromptAmount] = useState('');
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(() => (state.brokerEnvelopes.length === 1 ? state.brokerEnvelopes[0].id : null));
  const [showManualTicker, setShowManualTicker] = useState(false);
  const selectedEnv = state.brokerEnvelopes.find((e) => e.id === selectedEnvId) ?? null;

  // ── Computed positions from orders ──
  const { brokerOrders, holdings } = state;
  const positions = useMemo(() => computePositions({ brokerOrders, holdings }), [brokerOrders, holdings]);

  const totals = useMemo(() => {
    const stocksValue = positions.reduce((s, p) => s + p.value, 0);
    const stocksCost = positions.reduce((s, p) => s + p.cost, 0);
    const totalCash = state.brokerEnvelopes.reduce((s, e) => s + cashEur(e), 0);
    const totalValue = stocksValue + totalCash;
    const pnl = stocksValue - stocksCost;
    const pnlPct = stocksCost > 0 ? (pnl / stocksCost) * 100 : 0;
    return { stocksValue, stocksCost, totalCash, totalValue, pnl, pnlPct };
  }, [positions, state.brokerEnvelopes]);

  // ── Allocation pie data ──

  const [dividendFor, setDividendFor] = useState<DividendTarget | null>(null);
  const lineEdits = useLineEdits({ state, set });
  const { openEditPosition, openEditOrder, setPositionToDelete } = lineEdits;
  // ── Order form (state, fees, price lookup, saving): see portfolio/useOrderForm.ts ──
  const order = useOrderForm({ state, set, selectedEnv, positions, setPriceFetch, setShowAddOrderInEnv });
  const {
    setOrderDraft, orderForm, setOrderForm, setOrderError, fx,
  } = order;


  // No confirmation: deleted at once, with "Annuler" for a few seconds.
  const deleteOrder = (order: BrokerOrder) => {
    const id = order.id;
    offerUndo(order.ticker === 'DEPOT' || order.ticker === 'DCA' ? (isWithdrawal(order) ? 'Retrait supprimé' : 'Apport supprimé') : `${order.side === 'buy' ? 'Achat' : 'Vente'} supprimé${order.side === 'buy' ? '' : 'e'} · liquidités corrigées`, state);
    set((p) => {
      const newEnvelopes = p.brokerEnvelopes.map((e) => {
        if (e.id !== order.envelopeId) return e;
        return { ...e, cash: e.cash - orderCashDelta(order) };
      });
      return {
        ...p,
        brokerOrders: p.brokerOrders.filter((o) => o.id !== id),
        brokerEnvelopes: newEnvelopes,
      };
    });
  };

  const [contractImport, setContractImport] = useState<string | null>(null);

  const deleteEnvelope = (id: string) => {
    offerUndo(`Compte ${state.brokerEnvelopes.find((e) => e.id === id)?.name ?? ''} supprimé`, state);
    set((p) => ({
      ...p,
      brokerEnvelopes: p.brokerEnvelopes.filter((e) => e.id !== id),
      brokerOrders: p.brokerOrders.filter((o) => o.envelopeId !== id),
      holdings: p.holdings.filter((h) => h.envelopeId !== id),
      dcaSchedules: p.dcaSchedules.filter((d) => d.envelopeId !== id),
    }));
    setEnvToDelete(null);
    setSelectedEnvId(null);
  };


  const quickCashAdjust = (envelopeId: string, delta: number) => {
    const env = state.brokerEnvelopes.find((e) => e.id === envelopeId);
    if (!env) return;
    const newCash = Math.max(0, env.cash + delta);
    if (newCash === env.cash) return;
    set((p) => ({
      ...p,
      brokerEnvelopes: p.brokerEnvelopes.map((e) =>
        e.id === envelopeId ? { ...e, cash: newCash } : e,
      ),
      brokerOrders: [
        ...p.brokerOrders,
        {
          id: uid(),
          date: new Date().toISOString().slice(0, 10),
          side: (delta > 0 ? 'buy' : 'sell') as OrderSide,
          ticker: 'DEPOT',
          name: delta > 0 ? 'Apport' : 'Retrait',
          qty: 1,
          price: env.currency === 'USD' ? Math.abs(delta) / envFxRate(env) : Math.abs(delta),
          envelopeId,
          fees: 0,
          ttf: 0,
          ...(env.currency === 'USD' ? { currency: 'USD' as const, priceCcy: Math.abs(delta), fxRate: envFxRate(env) } : {}),
        },
      ].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  // ── DCA schedules ──
  const [showAddDca, setShowAddDca] = useState(false);

  // "+ Nouvel ordre" from the overview or the mobile "+" button: open the order form.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail === 'addAccount') { setShowAddEnv(true); return; }
      if ((e as CustomEvent).detail !== 'order') return;
      const env = state.brokerEnvelopes[0];
      if (!env) { setShowAddEnv(true); return; }
      setSelectedEnvId(env.id);
      setOrderForm((f) => ({ ...f, envelopeId: env.id, side: 'buy', ticker: '', name: '', isin: '', qty: '', price: '', fees: '', ttf: '' }));
      setOrderDraft({ type: 'Action', sector: '', country: '' });
      setOrderError(null);
      setShowAddOrderInEnv(true);
    };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  }, [state.brokerEnvelopes]);

  // Run due DCA schedules once when the page opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { set((p) => runDueSchedules(p)); }, []);
  // Funds with no verified preset: countries and sectors read on justETF (at the start, then every 3 months).
  useFundAutoFetch(state, set);

  // ── Price refresh ──
  const refreshPrices = async () => {
    if (refreshing || positions.length === 0) return;
    setRefreshing(true);
    setRefreshStatus(null);
    try {
      const { ok, fail, missing } = await refreshAllPrices(state, set);
      setRefreshStatus({ ok, fail, missing, at: Date.now() });
    } catch {
      setRefreshStatus({ ok: 0, fail: positions.length, missing: [], at: Date.now() });
    } finally {
      setRefreshing(false);
    }
  };

  // ── Local daily history (recorded by the app, see localSnapshots.ts) ──

  // ── Page layout (v2): one tab per account, lines visible, order in a side panel ──
  const view = selectedEnvId ?? 'all';
  const viewEnv = selectedEnv;
  const quotesAt = lastQuotesAt();
  const envPositionsOf = (envId: string) => positions.filter((p) => p.envelopeId === envId).slice().sort((a, b) => {
    const sa = a.sortOrder ?? null;
    const sb = b.sortOrder ?? null;
    if (sa !== null && sb !== null) return sa - sb;
    if (sa !== null) return -1;
    if (sb !== null) return 1;
    return b.value - a.value;
  });
  const holdingOf = (p: ComputedPosition) => state.holdings.find((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId);
  const scopePositions = view === 'all' ? positions : envPositionsOf(view);
  const scopeCash = view === 'all' ? totals.totalCash : (viewEnv ? cashEur(viewEnv) : 0);
  const scopeOrders = (view === 'all' ? state.brokerOrders : state.brokerOrders.filter((o) => o.envelopeId === view)).slice().sort((a, b) => b.date.localeCompare(a.date));
  const scopeDca = view === 'all' ? state.dcaSchedules : state.dcaSchedules.filter((d) => d.envelopeId === view);

  /** Opens the order panel, empty or pre-filled from a line (Acheter / Vendre). */
  const openOrder = (envId: string, side: OrderSide = 'buy', from?: ComputedPosition) => {
    const h = from ? holdingOf(from) : undefined;
    setOrderForm({ ...orderForm, envelopeId: envId, side, ticker: from?.ticker ?? '', name: from?.name ?? '', isin: from?.isin ?? h?.isin ?? '', qty: '', price: from ? String(from.currency === 'USD' && from.priceCcy ? from.priceCcy : from.price) : '', fees: '', autoFees: true, autoTtf: true, ttf: '', sectors: [], regions: [], sectorInput: '', regionInput: '', isBoursoEtf: false, brokerId: '', initial: false, currency: from?.currency === 'USD' ? 'USD' : 'EUR', fxRate: '' });
    setOrderDraft(h ? draftOf(h) : { type: 'Action', sector: '', country: '' });
    setOrderError(null);
    setPriceFetch({ loading: false, status: null, ok: false });
    setShowManualTicker(false);
    setShowAddOrderInEnv(true);
  };

  const card = 'rounded-xl border border-line bg-bg-card';
  const pnlCls = (v: number) => (v >= 0 ? 'text-gain' : 'text-accent-red');
  const signedEur = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), d)}`;

  /** Signed amount of an operation, in its account's currency. */
  const envOf = (id: string) => state.brokerEnvelopes.find((e) => e.id === id);
  /** Amount in the account's currency (dollars for a dollar account). */

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Investissements · {plural(state.brokerEnvelopes.length, 'compte')}</div>
          <h1 className="font-display num mt-1 text-[36px] sm:text-[40px] font-semibold leading-tight text-ink">{eur0(totals.totalValue)}</h1>
          {totals.stocksValue > 0 && (
            <div className="num mt-0.5 text-sm">
              <span className={`font-semibold ${pnlCls(totals.pnl)}`}>{totals.pnl >= 0 ? '▲' : '▼'} {signedEur(totals.pnl)} · {totals.pnl >= 0 ? '+' : ''}{fr(totals.pnlPct, 2)}&nbsp;%</span>{' '}
              <span className="text-ink-muted">de plus-value latente</span>
              {quotesAt ? <span className="text-ink-muted" title={`Cours du ${new Date(quotesAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`}> · {refreshing ? 'cours en cours de mise à jour…' : `cours mis à jour ${sinceText(quotesAt)}`}</span> : null}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {refreshStatus && (
            <span className="text-xs text-ink-muted">
              {refreshStatus.ok > 0 ? `${refreshStatus.ok} cours à jour` : ''}{refreshStatus.ok > 0 && refreshStatus.fail > 0 ? ' · ' : ''}{refreshStatus.missing.length ? <MissingQuotes names={refreshStatus.missing} /> : refreshStatus.fail > 0 ? `${refreshStatus.fail} introuvable${refreshStatus.fail > 1 ? 's' : ''}` : ''}
            </span>
          )}
          <button onClick={refreshPrices} disabled={refreshing || positions.length === 0} className="btn border border-line bg-bg-card font-medium text-ink hover:bg-bg-hover">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">Actualiser les cours</span><span className="sm:hidden">Cours</span>
          </button>
          <button onClick={() => setShowAddDca(true)} disabled={!state.brokerEnvelopes.length} className="btn border border-line bg-bg-card font-medium text-ink hover:bg-bg-hover">
            <CalendarClock className="h-4 w-4" /> <span className="hidden sm:inline">Versements programmés</span><span className="sm:hidden">Versements</span>
          </button>
          <button onClick={() => openOrder(viewEnv?.id ?? state.brokerEnvelopes[0]?.id ?? '')} disabled={!state.brokerEnvelopes.length} className="btn-primary">+ <span className="hidden sm:inline">Nouvel ordre</span><span className="sm:hidden">Ordre</span></button>
        </div>
      </div>

      {/* Onglets */}
      <div role="tablist" aria-label="Comptes" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {[{ id: 'all', label: 'Tous les comptes', value: totals.totalValue }, ...state.brokerEnvelopes.map((e) => ({ id: e.id, label: e.name, value: cashEur(e) + envPositionsOf(e.id).reduce((s, p) => s + p.value, 0) }))].map((t) => (
          <button key={t.id} role="tab" aria-selected={view === t.id} onClick={() => setSelectedEnvId(t.id === 'all' ? null : t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm ${view === t.id ? 'border-brand font-semibold text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>
            {t.label} <span className="num font-normal text-ink-muted">{eur0(t.value)}</span>
          </button>
        ))}
        <button onClick={() => setShowAddEnv(true)} className="whitespace-nowrap px-3.5 py-2.5 text-sm font-medium text-brand hover:underline">+ Ajouter un compte</button>
      </div>

      {showAddEnv && <NewAccountForm state={state} set={set} fx={fx} onClose={() => setShowAddEnv(false)} />}

      {state.brokerEnvelopes.length === 0 && !showAddEnv && (
        <section className={`${card} p-8 text-center`}>
          <p className="text-ink font-medium">Aucun compte pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Crée ton PEA, ton CTO ou ton assurance vie, puis ajoute tes lignes avec « Nouvel ordre ».</p>
          <button onClick={() => setShowAddEnv(true)} className="btn-primary mt-4">+ Ajouter un compte</button>
        </section>
      )}

      {/* Vue « Tous les comptes » : un résumé par compte */}
      {view === 'all' && state.brokerEnvelopes.length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <h2 className="text-[15px] font-semibold text-ink">Tes comptes</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm num">
              <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="py-2 font-normal">Compte</th><th className="py-2 text-right font-normal">Liquidités</th><th className="py-2 text-right font-normal">Titres</th>
                <th className="py-2 text-right font-normal">Plus-value</th><th className="py-2 text-right font-normal">Total</th><th className="w-[150px] py-2 pl-5 text-left font-normal">Poids</th></tr></thead>
              <tbody>
                {state.brokerEnvelopes.map((e) => {
                  const ps = envPositionsOf(e.id);
                  const v = ps.reduce((s, p) => s + p.value, 0);
                  const pnl = ps.reduce((s, p) => s + p.pnl, 0);
                  const cost = ps.reduce((s, p) => s + p.cost, 0);
                  return (
                    <tr key={e.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-bg-hover/60" onClick={() => setSelectedEnvId(e.id)}>
                      <td className="py-2.5"><div className="font-medium text-ink">{e.name}</div><div className="text-xs text-ink-muted">{e.kind}{e.currency === 'USD' ? ' en dollars' : ''} · {plural(ps.length, 'ligne')}</div></td>
                      <td className="py-2.5 text-right text-ink">{eur0(cashEur(e))}{e.currency === 'USD' && <div className="text-xs text-ink-muted">{usdFmt(e.cash, 0)}</div>}</td>
                      <td className="py-2.5 text-right text-ink">{eur0(v)}</td>
                      <td className={`py-2.5 text-right ${pnlCls(pnl)}`}>{ps.length ? <>{signedEur(pnl, 0)} <span className="text-xs">({pnl >= 0 ? '+' : ''}{fr(cost ? (pnl / cost) * 100 : 0, 1)}&nbsp;%)</span></> : '—'}</td>
                      <td className="py-2.5 text-right font-semibold text-ink">{eur0(cashEur(e) + v)}</td>
                      {/* Share of this account in all the accounts (lines and cash). */}
                      <td className="py-2.5 pl-5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line-soft"><div className="h-2 rounded-full bg-brand" style={{ width: `${totals.totalValue > 0 ? ((cashEur(e) + v) / totals.totalValue) * 100 : 0}%` }} /></div>
                          <span className="w-12 text-right text-xs text-ink-muted">{fr(totals.totalValue > 0 ? ((cashEur(e) + v) / totals.totalValue) * 100 : 0, 1)}&nbsp;%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Vue d’un compte */}
      {viewEnv && <AccountView state={state} set={set} viewEnv={viewEnv} fx={fx} refreshing={refreshing} envOf={envOf} envPositionsOf={envPositionsOf} holdingOf={holdingOf}
        openOrder={openOrder} openEditPosition={openEditPosition} setPositionToDelete={setPositionToDelete} setEnvToDelete={setEnvToDelete} setShowCashPrompt={setShowCashPrompt}
        setDividendFor={setDividendFor} setContractImport={setContractImport} />}

      {/* Répartitions, dividendes, frais, performance */}
      <Breakdowns state={state} set={set} view={view} viewEnv={viewEnv} positions={positions} scopePositions={scopePositions} scopeCash={scopeCash} holdingOf={holdingOf} envOf={envOf}
        onAddDividend={() => setDividendFor({ envelopeId: '', ticker: '', name: '' })} onImportStatement={(id) => setContractImport(id)} />

      {/* Versements programmés (liste et fenêtre d’ajout) */}
      <DcaSection state={state} set={set} schedules={scopeDca} open={showAddDca} onOpen={() => setShowAddDca(true)} onClose={() => setShowAddDca(false)} />

      {/* Historique */}
      <History orders={scopeOrders} view={view} envelopes={state.brokerEnvelopes} onEdit={openEditOrder} onDelete={deleteOrder} />

      {/* Modifier / supprimer une ligne ou une opération */}
      {lineEdits.modals}

      {/* Delete order confirmation */}
      {/* Delete envelope confirmation */}
      <Modal open={!!envToDelete} onClose={() => setEnvToDelete(null)} title="Supprimer l'enveloppe" maxWidth="max-w-md">
        {envToDelete && (
          <div>
            <p className="text-sm text-ink-muted">
              Supprimer l'enveloppe <span className="font-semibold text-ink">{envToDelete.name}</span> ({envToDelete.kind}) ?
            </p>
            {(() => {
              const envOrders = state.brokerOrders.filter((o) => o.envelopeId === envToDelete.id);
              const envHoldings = state.holdings.filter((h) => h.envelopeId === envToDelete.id);
              const envDcas = state.dcaSchedules.filter((d) => d.envelopeId === envToDelete.id);
              const hasData = envOrders.length > 0 || envHoldings.length > 0 || envDcas.length > 0;
              if (!hasData) return null;
              return (
                <div className="mt-3 rounded-lg border border-accent-amber/30 bg-accent-amber/10 px-3 py-2.5 space-y-1.5">
                  <p className="text-xs font-semibold text-accent-amber">Les éléments suivants seront également supprimés :</p>
                  {envOrders.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envOrders.length} transaction{envOrders.length > 1 ? 's' : ''}</p>}
                  {envHoldings.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envHoldings.length} position{envHoldings.length > 1 ? 's' : ''}</p>}
                  {envDcas.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envDcas.length} versement{envDcas.length > 1 ? 's' : ''} programmé{envDcas.length > 1 ? 's' : ''}</p>}
                </div>
              );
            })()}
            <p className="text-xs text-ink-faint mt-2">Cette action est irréversible. Le cash et toutes les données associées seront perdus.</p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setEnvToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => deleteEnvelope(envToDelete.id)} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete DCA confirmation */}
      {/* Panneau « Nouvel ordre » (à droite) */}
      <OrderPanel order={order} state={state} set={set} positions={positions} scopePositions={scopePositions} envOf={envOf} orderModalRef={orderModalRef}
        showAddOrderInEnv={showAddOrderInEnv} setShowAddOrderInEnv={setShowAddOrderInEnv} priceFetch={priceFetch} showManualTicker={showManualTicker} setShowManualTicker={setShowManualTicker}
        showCashPrompt={showCashPrompt} setShowCashPrompt={setShowCashPrompt} cashPromptAmount={cashPromptAmount} setCashPromptAmount={setCashPromptAmount} quickCashAdjust={quickCashAdjust}
        dividendFor={dividendFor} setDividendFor={setDividendFor} contractImport={contractImport} setContractImport={setContractImport} />
    </div>
  );
}
