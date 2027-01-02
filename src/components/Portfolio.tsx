import PageTabs from '@/components/PageTabs';
import InvestTabs, { INVEST_TABS, type InvestTab } from '@/components/portfolio/tabs/InvestTabs';
import LineSheet from '@/components/portfolio/LineSheet';
import SplitNotice from '@/components/portfolio/SplitNotice';
import MissingQuotes from '@/components/MissingQuotes';
import { offerUndo } from '@/undo';
import { isOpen, renameAccount } from '@/closeAccount';
import ClosedAccounts from '@/components/portfolio/ClosedAccounts';
import { accountEmptied, deleteAccount } from '@/closedAccounts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFundAutoFetch } from '@/fundFetch';
import { RefreshCw } from 'lucide-react';
import type { AppState, BrokerEnvelope, BrokerOrder, OrderSide } from '@/types';

/** "0,5" → 0.5; empty or invalid → 0. */
import { isoLocal, FIRST, eur0, fr, uid, plural } from '@/format';
import { Modal } from '@/components/ui';
import DcaSection from '@/components/portfolio/DcaSection';
import EnvelopesCard from '@/components/portfolio/EnvelopesCard';
import InvestHero, { HeroBox } from '@/components/portfolio/InvestHero';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { mixKind } from '@/exposureLines';
import { dividendsOf } from '@/returnRate';
import { curveOrders, hasCurve } from '@/contractPerf';
import InPlace from '@/components/InPlace';
import History from '@/components/portfolio/History';
import Breakdowns from '@/components/portfolio/Breakdowns';
import { isWithdrawal } from '@/components/portfolio/orders';
import { runDueSchedules } from '@/dcaRun';
import { useOrderForm } from '@/components/portfolio/useOrderForm';
import OrderPanel from '@/components/portfolio/OrderPanel';
import SaleRecap from '@/components/portfolio/SaleRecap';
import AccountView from '@/components/portfolio/AccountView';
import { CustomBar, CustomButton, CustomProvider, useCustomPage } from '@/components/CustomBlocks';
import { BREAKDOWN_BACK, BREAKDOWN_EXTRAS, BREAKDOWN_LABELS, IN_TABS } from '@/components/portfolio/Breakdowns';
import { dayGain, noQuoteText, noQuoteToday } from '@/dayGain';
import { sessionWord } from '@/brief';
import { useDaily } from '@/useDaily';
import { useLineEdits } from '@/components/portfolio/useLineEdits';
import NewAccountForm from '@/components/portfolio/NewAccountForm';





import { type DividendTarget } from '@/components/Dividends';
import { computePositions, orderCashDelta, type ComputedPosition } from '@/positions';
import { draftOf } from '@/exposure';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import { cashEur, envFxRate } from '@/fx';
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
  return days === 1 ? `hier à ${hour}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(...FIRST)} à ${hour}`;
}

const LABELS: Record<string, string> = { ...Object.fromEntries(Object.entries(BREAKDOWN_LABELS).filter(([id]) => id !== 'comptes' && id !== 'pays')), secteurs: 'Secteurs et pays' };
/** Over all the accounts, these cards have their own tab. */
const OVERVIEW_LABELS = Object.fromEntries(Object.entries(BREAKDOWN_LABELS).filter(([id]) => !IN_TABS.includes(id)));

export default function Portfolio({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  // Country under the mouse, on the map or in the list next to it: both light it up.
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{ ok: number; fail: number; missing: string[]; at: number } | null>(null);
  const [showAddOrderInEnv, setShowAddOrderInEnv] = useState(false);
  // An order opened from an account goes there; only the menu's « Un achat ou une vente » has to ask.
  const [askAccount, setAskAccount] = useState(false);
  const [priceFetch, setPriceFetch] = useState<{ loading: boolean; status: string | null; ok: boolean }>({ loading: false, status: null, ok: false });
  const [envToDelete, setEnvToDelete] = useState<BrokerEnvelope | null>(null);
  const [showCashPrompt, setShowCashPrompt] = useState<{ envelopeId: string; mode: 'deposit' | 'withdraw' } | null>(null);
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const [tab, setTab] = useState<InvestTab>('comptes');
  const [sheetOf, setSheetOf] = useState<ComputedPosition | null>(null);
  const [showManualTicker, setShowManualTicker] = useState(false);
  const selectedEnv = state.brokerEnvelopes.find((e) => e.id === selectedEnvId) ?? null;

  // ── Computed positions from orders ──
  const { brokerOrders, holdings } = state;
  const positions = useMemo(() => computePositions({ brokerOrders, holdings }), [brokerOrders, holdings]);
  const daily = useDaily(state);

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
  const [soldId, setSoldId] = useState<string | null>(null);
  const order = useOrderForm({ state, set, selectedEnv, positions, setPriceFetch, setShowAddOrderInEnv, onSold: setSoldId });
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
    set((p) => deleteAccount(p, id));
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
          date: isoLocal(),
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

  // The mobile "+" button or the first steps guide: open the order form.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail === 'addAccount') { e.preventDefault(); setShowAddEnv(true); return; }
      if ((e as CustomEvent).detail !== 'order') return;
      e.preventDefault(); // handled: the app stops sending it
      const env = state.brokerEnvelopes.find(isOpen);
      if (!env) { setShowAddEnv(true); return; }
      setSelectedEnvId(env.id);
      setOrderForm((f) => ({ ...f, envelopeId: env.id, side: 'buy', ticker: '', name: '', isin: '', qty: '', price: '', fees: '', ttf: '', etfFree: null }));
      setAskAccount(state.brokerEnvelopes.filter(isOpen).length > 1);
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
  const shownTab = view === 'all' && state.brokerEnvelopes.length ? tab : 'comptes';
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
    setOrderForm({ ...orderForm, envelopeId: envId, side, ticker: from?.ticker ?? '', name: from?.name ?? '', isin: from?.isin ?? h?.isin ?? '', qty: '', price: from ? String(from.currency === 'USD' && from.priceCcy ? from.priceCcy : from.price) : '', fees: '', autoFees: true, autoTtf: true, ttf: '', sectors: [], regions: [], sectorInput: '', regionInput: '', etfFree: null, brokerId: '', initial: false, currency: from?.currency === 'USD' ? 'USD' : 'EUR', fxRate: '' });
    setOrderDraft(h ? draftOf(h) : { type: 'Action', sector: '', country: '' });
    setOrderError(null);
    setPriceFetch({ loading: false, status: null, ok: false });
    setShowManualTicker(false);
    setAskAccount(false);
    setShowAddOrderInEnv(true);
  };

  const custom = useCustomPage('noobtrack-invest-layout', BREAKDOWN_EXTRAS, BREAKDOWN_BACK);
  const [panel, setPanel] = useState<'historique' | 'versements' | null>(null), closePanel = useCallback(() => setPanel(null), []);
  const held = positions.filter((p) => p.qty > 0);
  const mixAll = { etf: 0, stock: 0, scpi: 0, cash: totals.totalCash };
  for (const p of held) mixAll[mixKind(holdingOf(p))] += p.value;
  const todayAll = dayGain(held, daily);
  const noQuote = noQuoteToday(held, daily);
  // An account read from statements comes in at its first statement; one without any listed fund has no curve.
  const heroOrders = useMemo(() => curveOrders(state), [state]);
  const leftOut = state.brokerEnvelopes.filter((e) => isOpen(e) && envPositionsOf(e.id).length > 0 && !hasCurve(state, e)).map((e) => e.name);
  const fxOf = (id: string) => { const e = state.brokerEnvelopes.find((x) => x.id === id); return e?.currency === 'USD' && e.fxRate ? e.fxRate : 1; };
  const divYear = (state.dividends ?? []).filter((d) => d.date.startsWith(String(new Date().getFullYear()))).reduce((s, d) => s + d.amount / fxOf(d.envelopeId), 0);

  /** Signed amount of an operation, in its account's currency. */
  const envOf = (id: string) => state.brokerEnvelopes.find((e) => e.id === id);
  /** Amount in the account's currency (dollars for a dollar account). */

  return (
    <CustomProvider value={custom}>
    <div className="mx-auto flex max-w-page flex-col gap-6">
      {view === 'all' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[22px] font-semibold text-ink">Investissements</h1>
            <div className="flex flex-wrap items-center gap-2">
              {shownTab === 'comptes' && positions.length > 0 && (
                <span className="num rounded-full border border-line bg-bg-card px-3 py-1 text-[12.5px] text-ink-muted" title={quotesAt ? `Cours du ${new Date(quotesAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(...FIRST)}` : 'Les cours de tes lignes n’ont pas encore été lus'}>
                  {quotesAt ? `cours ${sinceText(quotesAt)}` : 'cours pas encore lus'} <button onClick={refreshPrices} disabled={refreshing} className="ml-2 font-medium text-brand hover:underline disabled:opacity-50" title="Relire les derniers cours de tes lignes"><RefreshCw className={`inline h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> actualiser</button>
                </span>
              )}
              {refreshStatus && (refreshStatus.fail > 0 || refreshStatus.missing.length > 0) && <span className="text-xs text-ink-muted">{refreshStatus.missing.length ? <MissingQuotes names={refreshStatus.missing} /> : `${refreshStatus.fail} cours non lus`}</span>}
              {shownTab === 'comptes' && <CustomButton className="mr-1" />}
            </div>
          </div>
          {state.brokerEnvelopes.length > 0 && <PageTabs label="Investissements" tabs={INVEST_TABS} value={shownTab} onChange={setTab} />}
          {shownTab === 'comptes' && <SplitNotice state={state} set={set} />}
          {shownTab === 'comptes' && state.brokerEnvelopes.length > 0 && (
            <InvestHero label={`Investissements · ${plural(state.brokerEnvelopes.filter(isOpen).length, 'compte')}`} total={totals.totalValue} pnl={totals.pnl} pnlPct={totals.pnlPct} invested={totals.stocksCost}
              mix={mixAll} orders={heroOrders} dividends={dividendsOf(heroOrders, state.brokerEnvelopes, state.dividends, true)} envelopes={state.brokerEnvelopes} curveLabel="Performance" leftOut={leftOut}
              boxes={<>
                <HeroBox label={sessionWord(daily)} value={todayAll ? `${todayAll.eur >= 0 ? '+' : '−'}${eur0(Math.abs(todayAll.eur))}` : '—'} tone={todayAll ? (todayAll.eur >= 0 ? 'up' : 'down') : undefined}
                  title={`Variation depuis la clôture de la veille, sur les lignes qui ont un cours du jour.${noQuoteText(noQuote)}`}>{todayAll ? `${todayAll.pct >= 0 ? '+' : '−'}${fr(Math.abs(todayAll.pct), 2)}\u00a0% ${noQuote.length ? `· ${plural(noQuote.length, 'ligne')} sans cours du jour` : 'sur tes lignes'}` : 'cours pas encore lus'}</HeroBox>
                <HeroBox label={`Dividendes ${new Date().getFullYear()}`} value={eur0(divYear)} title="Dividendes notés dans l’appli cette année, tous comptes">reçus cette année</HeroBox>
              </>} />
          )}
        </>
      )}

      {/* Vue d’un compte */}
      {viewEnv && <AccountView state={state} set={set} viewEnv={viewEnv} fx={fx} refreshing={refreshing} envOf={envOf} envPositionsOf={envPositionsOf} holdingOf={holdingOf}
        openOrder={openOrder} openEditPosition={openEditPosition} setPositionToDelete={setPositionToDelete} setEnvToDelete={setEnvToDelete} cashPrompt={showCashPrompt} setShowCashPrompt={setShowCashPrompt} quickCashAdjust={quickCashAdjust}
        setDividendFor={setDividendFor} setContractImport={setContractImport}
        onBack={() => { setPanel(null); setShowCashPrompt(null); setSelectedEnvId(null); }} onShowDca={() => setPanel('versements')} onShowHistory={() => setPanel('historique')} />}

      {viewEnv && panel === 'historique' && <InPlace label={`Historique · ${viewEnv.name}`} onClose={closePanel}>
        <History bare orders={scopeOrders} view={view} envelopes={state.brokerEnvelopes} onEdit={openEditOrder} onDelete={deleteOrder}
          onOwned={(o, owned) => set((p) => ({ ...p, brokerOrders: p.brokerOrders.map((x) => (x.id === o.id ? { ...x, owned: owned || undefined } : x)) }))} />
      </InPlace>}

      {showAddEnv && <NewAccountForm state={state} set={set} fx={fx} onClose={() => setShowAddEnv(false)} />}

      {state.brokerEnvelopes.length === 0 && !showAddEnv && (
        <section className={`${DASH_FRAME} p-8 text-center`}>
          <p className="text-ink font-medium">Aucun compte pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Crée ton PEA, ton CTO ou ton assurance vie, puis ouvre-le pour noter tes achats avec « Nouvel ordre ».</p>
          <button onClick={() => setShowAddEnv(true)} className="btn-primary mt-4 rounded-full">+ Ajouter un compte</button>
        </section>
      )}

      {shownTab !== 'comptes' && <InvestTabs tab={shownTab} state={state} set={set} onOpenLine={setSheetOf} onAddDividend={setDividendFor} />}
      {sheetOf && <LineSheet state={state} set={set} position={sheetOf} accountName={envOf(sheetOf.envelopeId)?.name ?? ''} onClose={() => setSheetOf(null)}
        onOrder={(side) => { const p = sheetOf; setSheetOf(null); openOrder(p.envelopeId, side, p); }} />}

      {/* Pays, secteurs (et, masquées par défaut, les autres cartes : composition, dividendes, frais…) */}
      {shownTab === 'comptes' && <><Breakdowns state={state} set={set} onOpenLine={setSheetOf} onDividends={() => setTab('dividendes')} view={view} viewEnv={viewEnv} positions={positions} scopePositions={scopePositions} scopeCash={scopeCash} holdingOf={holdingOf} envOf={envOf}
        onAddDividend={() => setDividendFor({ envelopeId: '', ticker: '', name: '' })} onImportStatement={(id) => setContractImport(id)} sectorsHidden={custom.layout.hidden.includes('secteurs')}
        accounts={view === 'all' && state.brokerEnvelopes.length > 0 ? <EnvelopesCard envs={state.brokerEnvelopes.filter(isOpen)} positionsOf={envPositionsOf} holdingOf={holdingOf} cashEur={cashEur} daily={daily}
          onOpen={setSelectedEnvId} onRename={(id, name) => set((p) => renameAccount(p, id, name))} onAdd={() => setShowAddEnv(true)}><ClosedAccounts state={state} set={set} /></EnvelopesCard> : undefined} />
      <CustomBar labels={view === 'all' ? OVERVIEW_LABELS : LABELS} /></>}

      <Modal side open={panel === 'versements'} onClose={() => setPanel(null)} title={view === 'all' ? 'Versements programmés' : `Versements programmés · ${viewEnv?.name ?? ''}`} maxWidth="max-w-3xl">
        <DcaSection state={state} set={set} schedules={scopeDca} open={showAddDca} onOpen={() => setShowAddDca(true)} onClose={() => setShowAddDca(false)} />
      </Modal>

      {/* Modifier / supprimer une ligne ou une opération */}
      {lineEdits.modals}

      {/* Delete order confirmation */}
      {/* Delete envelope confirmation */}
      <Modal open={!!envToDelete} onClose={() => setEnvToDelete(null)} title="Supprimer l'enveloppe" maxWidth="max-w-md">
        {envToDelete && (
          <div>
            <p className="text-sm text-ink-muted">
              Supprimer l'enveloppe <span className="font-medium text-ink">{envToDelete.name}</span> ({envToDelete.kind}) ?
            </p>
            {(() => {
              const envOrders = state.brokerOrders.filter((o) => o.envelopeId === envToDelete.id);
              const envHoldings = state.holdings.filter((h) => h.envelopeId === envToDelete.id);
              const envDcas = state.dcaSchedules.filter((d) => d.envelopeId === envToDelete.id);
              const hasData = envOrders.length > 0 || envHoldings.length > 0 || envDcas.length > 0;
              if (!hasData) return null;
              if (accountEmptied(state, envToDelete)) return <p className="mt-3 text-xs text-ink-muted">Ce compte est vide : ses opérations restent dans l’historique, pour que tes gains et ton épargne restent justes.</p>;
              return (
                <div className="mt-3 rounded-lg border border-accent-amber/30 bg-accent-amber/10 px-3 py-2 space-y-2">
                  <p className="text-xs font-medium text-accent-amber">Les éléments suivants seront également supprimés :</p>
                  {envOrders.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envOrders.length} transaction{envOrders.length > 1 ? 's' : ''}</p>}
                  {envHoldings.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envHoldings.length} position{envHoldings.length > 1 ? 's' : ''}</p>}
                  {envDcas.length > 0 && <p className="text-xs text-ink-muted flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" /> {envDcas.length} versement{envDcas.length > 1 ? 's' : ''} programmé{envDcas.length > 1 ? 's' : ''}</p>}
                </div>
              );
            })()}
            {!accountEmptied(state, envToDelete) && <p className="text-xs text-ink-faint mt-2">Cette action est irréversible. Le cash et toutes les données associées seront perdus.</p>}
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setEnvToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => deleteEnvelope(envToDelete.id)} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete DCA confirmation */}
      {/* Panneau « Nouvel ordre » (à droite) */}
      <OrderPanel askAccount={askAccount} order={order} state={state} set={set} positions={positions} scopePositions={scopePositions} envOf={envOf}
        showAddOrderInEnv={showAddOrderInEnv} setShowAddOrderInEnv={setShowAddOrderInEnv} priceFetch={priceFetch} showManualTicker={showManualTicker} setShowManualTicker={setShowManualTicker}
        dividendFor={dividendFor} setDividendFor={setDividendFor} contractImport={contractImport} setContractImport={setContractImport} />
      {soldId && <SaleRecap state={state} saleId={soldId} onClose={() => setSoldId(null)} />}
    </div>
    </CustomProvider>
  );
}
