import { offerUndo } from '@/undo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, CalendarClock, GripVertical } from 'lucide-react';
import type { AppState, BrokerEnvelope, BrokerOrder, OrderSide } from '@/types';

/** "0,5" → 0.5; empty or invalid → 0. */
const toPct = (v: string) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };
import { eur, eur0, uid, fr, qty, plural } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import DcaSection from '@/components/portfolio/DcaSection';
import History from '@/components/portfolio/History';
import Breakdowns from '@/components/portfolio/Breakdowns';
import { isWithdrawal } from '@/components/portfolio/orders';
import { runDueSchedules } from '@/dcaRun';
import { useOrderForm } from '@/components/portfolio/useOrderForm';
import OrderPanel from '@/components/portfolio/OrderPanel';





import { type DividendTarget } from '@/components/Dividends';
import { computePositions, orderCashDelta, type ComputedPosition } from '@/positions';
import { peaStatus, taxedAtSale } from '@/envelopeTax';
import { countryFromIsin, draftOf, draftToHolding, exposureOf, isFund, presetById, presetFor, countryFromTicker, sectorFromYahoo, UNKNOWN } from '@/exposure';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import { allowsUsd, cashEur, envFxRate, fxDateFr, refreshFx, usdFmt } from '@/fx';
import ExposureEditor, { type ExposureDraft } from '@/components/ExposureEditor';
import { contractPreset, contractSummary, feesOf, isContractKind, OTHER_CONTRACT, presetsFor, type ContractFees } from '@/contracts';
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
  const [refreshStatus, setRefreshStatus] = useState<{ ok: number; fail: number; at: number } | null>(null);
  const [editingOrder, setEditingOrder] = useState<BrokerOrder | null>(null);
  const [editOrderForm, setEditOrderForm] = useState({ ticker: '', name: '', isin: '' });
  const [editOrderError, setEditOrderError] = useState<string | null>(null);
  const [editingPosition, setEditingPosition] = useState<ComputedPosition | null>(null);
  const [editPosForm, setEditPosForm] = useState({ ticker: '', name: '', isin: '', draft: { type: 'Action', sector: '', country: '' } as ExposureDraft });
  const [editPosError, setEditPosError] = useState<string | null>(null);
  const [positionToDelete, setPositionToDelete] = useState<ComputedPosition | null>(null);
  const [showAddOrderInEnv, setShowAddOrderInEnv] = useState(false);
  const orderModalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showAddOrderInEnv && orderModalRef.current) {
      orderModalRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showAddOrderInEnv]);
  const [draggedTicker, setDraggedTicker] = useState<string | null>(null);
  const [dragOverTicker, setDragOverTicker] = useState<string | null>(null);
  const [envNameDraft, setEnvNameDraft] = useState('');
  const [isRenamingEnv, setIsRenamingEnv] = useState(false);
  const [priceFetch, setPriceFetch] = useState<{ loading: boolean; status: string | null; ok: boolean }>({ loading: false, status: null, ok: false });
  const [envToDelete, setEnvToDelete] = useState<BrokerEnvelope | null>(null);
  const [showCashPrompt, setShowCashPrompt] = useState<{ envelopeId: string; mode: 'deposit' | 'withdraw' } | null>(null);
  const [cashPromptAmount, setCashPromptAmount] = useState('');
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(() => (state.brokerEnvelopes.length === 1 ? state.brokerEnvelopes[0].id : null));
  const [lineFilter, setLineFilter] = useState<'all' | 'etf' | 'stock'>('all');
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
  // ── Order form (state, fees, price lookup, saving): see portfolio/useOrderForm.ts ──
  const order = useOrderForm({ state, set, selectedEnv, positions, setPriceFetch, setShowAddOrderInEnv });
  const {
    setOrderDraft, orderForm, setOrderForm, setOrderError, fx,
  } = order;

  const reorderPosition = (envelopeId: string, fromTicker: string, toTicker: string) => {
    set((p) => {
      const envHoldings = p.holdings.filter((h) => h.envelopeId === envelopeId);
      const otherHoldings = p.holdings.filter((h) => h.envelopeId !== envelopeId);
      const sorted = envHoldings.slice().sort((a, b) => {
        const sa = a.sortOrder ?? 9999;
        const sb = b.sortOrder ?? 9999;
        return sa - sb;
      });
      const fromIdx = sorted.findIndex((h) => h.ticker === fromTicker);
      const toIdx = sorted.findIndex((h) => h.ticker === toTicker);
      if (fromIdx === -1 || toIdx === -1) return p;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);
      const renumbered = sorted.map((h, i) => ({ ...h, sortOrder: i }));
      return { ...p, holdings: [...otherHoldings, ...renumbered] };
    });
  };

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

  const openEditPosition = (pos: ComputedPosition) => {
    const holding = state.holdings.find((h) => h.ticker === pos.ticker && h.envelopeId === pos.envelopeId);
    setEditingPosition(pos);
    const draft = draftOf(holding);
    setEditPosForm({ ticker: pos.ticker, name: pos.name, isin: pos.isin ?? '', draft });
    setEditPosError(null);
    // A share without sector or country: look them up now (sector from Yahoo, country from ISIN or listing).
    if (draft.type === 'Action' && (!draft.sector || !draft.country)) {
      const country = draft.country || countryFromIsin(pos.isin) || countryFromTicker(pos.ticker) || '';
      if (country !== draft.country) setEditPosForm((f) => (f ? { ...f, draft: { ...f.draft, country: f.draft.country || country } } : f));
      if (!draft.sector) {
        fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: pos.isin || pos.ticker.replace(/^[A-Z]+:/, '') }) })
          .then((r) => r.json()).then((j) => {
            const list: { symbol?: string; sector?: string }[] = Array.isArray(j?.results) ? j.results : [];
            const hit = list.find((x) => x.symbol?.toUpperCase() === pos.ticker.toUpperCase()) ?? (pos.isin ? list[0] : undefined);
            const sector = sectorFromYahoo(hit?.sector);
            if (sector) setEditPosForm((f) => (f && !f.draft.sector ? { ...f, draft: { ...f.draft, sector } } : f));
          }).catch(() => { /* offline */ });
      }
    }
  };

  const submitEditPosition = () => {
    if (!editingPosition) return;
    if (!editPosForm.ticker.trim()) { setEditPosError('Veuillez saisir un ticker.'); return; }
    const newTicker = editPosForm.ticker.trim().toUpperCase();
    const newName = editPosForm.name.trim() || newTicker;
    const oldTicker = editingPosition.ticker;
    const envId = editingPosition.envelopeId;
    const newIsin = editPosForm.isin.trim().toUpperCase() || undefined;
    set((p) => {
      const newOrders = p.brokerOrders.map((o) =>
        o.envelopeId === envId && o.ticker === oldTicker ? { ...o, ticker: newTicker, name: newName, isin: newIsin } : o,
      );
      const newHoldings = p.holdings.map((h) => {
        if (h.ticker === oldTicker && h.envelopeId === envId) {
          return {
            ...h,
            ticker: newTicker,
            name: newName,
            ...draftToHolding(editPosForm.draft),
            isin: newIsin,
            manualPrice: null,
          };
        }
        return h;
      });
      return { ...p, brokerOrders: newOrders, holdings: newHoldings };
    });
    setEditingPosition(null);
  };

  const confirmDeletePosition = () => {
    if (!positionToDelete) return;
    const { ticker, envelopeId } = positionToDelete;
    offerUndo(`Ligne ${positionToDelete.name} supprimée`, state);
    set((p) => {
      const env = p.brokerEnvelopes.find((e) => e.id === envelopeId);
      const posOrders = p.brokerOrders.filter((o) => o.ticker === ticker && o.envelopeId === envelopeId && o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
      const netCost = -posOrders.reduce((s, o) => s + orderCashDelta(o), 0);
      const newCash = env ? Math.max(0, env.cash + netCost) : 0;
      return {
        ...p,
        brokerOrders: p.brokerOrders.filter((o) => !(o.ticker === ticker && o.envelopeId === envelopeId && o.ticker !== 'DEPOT' && o.ticker !== 'DCA')),
        holdings: p.holdings.filter((h) => !(h.ticker === ticker && h.envelopeId === envelopeId)),
        brokerEnvelopes: p.brokerEnvelopes.map((e) => e.id === envelopeId ? { ...e, cash: newCash } : e),
      };
    });
    setPositionToDelete(null);
  };

  const openEditOrder = (o: BrokerOrder) => {
    setEditingOrder(o);
    setEditOrderForm({ ticker: o.ticker, name: o.name, isin: o.isin ?? '' });
    setEditOrderError(null);
  };

  const submitEditOrder = () => {
    if (!editingOrder) return;
    if (!editOrderForm.ticker.trim()) { setEditOrderError('Veuillez saisir un ticker.'); return; }
    const newTicker = editOrderForm.ticker.trim().toUpperCase();
    const newName = editOrderForm.name.trim() || newTicker;
    const newIsin = editOrderForm.isin.trim().toUpperCase() || undefined;
    const oldTicker = editingOrder.ticker;
    set((p) => {
      const newOrders = p.brokerOrders.map((o) =>
        o.id === editingOrder.id ? { ...o, ticker: newTicker, name: newName, isin: newIsin } : o,
      );
      const newHoldings = p.holdings.map((h) => {
        if (h.ticker === oldTicker && h.envelopeId === editingOrder.envelopeId) {
          return { ...h, ticker: newTicker, name: newName, isin: newIsin || h.isin };
        }
        return h;
      });
      return { ...p, brokerOrders: newOrders, holdings: newHoldings };
    });
    setEditingOrder(null);
  };

  // ── Envelope form ──
  const emptyEnvForm = () => ({ name: '', kind: 'PEA' as BrokerEnvelope['kind'], cash: '', brokerId: 'boursobank_decouverte', currency: 'EUR' as 'EUR' | 'USD', fxRate: '', contractId: '', mode: '', custom: { entryPct: '0', mgmtUcPct: '', mgmtEuroPct: '', pilotPct: '0', tradePct: '0' } });
  const [envForm, setEnvForm] = useState(emptyEnvForm);
  /** Kind change: an assurance vie / PER starts on its first contract on offer. */
  const setEnvKind = (kind: BrokerEnvelope['kind']) => {
    const first = presetsFor(kind)[0];
    setEnvForm((f) => ({ ...f, kind, contractId: isContractKind(kind) ? (first?.id ?? OTHER_CONTRACT) : '', mode: first?.modes[0].id ?? 'libre' }));
  };
  const customFees = (c: Record<keyof ContractFees, string>): ContractFees => ({
    entryPct: toPct(c.entryPct), mgmtUcPct: toPct(c.mgmtUcPct), mgmtEuroPct: toPct(c.mgmtEuroPct), pilotPct: toPct(c.pilotPct), tradePct: toPct(c.tradePct),
  });
  const [envError, setEnvError] = useState<string | null>(null);
  const [showFees, setShowFees] = useState(false);
  const [contractImport, setContractImport] = useState<string | null>(null);
  const [feesDraft, setFeesDraft] = useState<Record<keyof ContractFees, string> | null>(null);

  const addEnvelope = () => {
    if (!envForm.name.trim()) return;
    const usd = envForm.currency === 'USD' && allowsUsd(envForm.kind);
    const rate = Number(String(envForm.fxRate).replace(',', '.')) || fx?.usd || 0;
    if (isContractKind(envForm.kind) && (!envForm.contractId || envForm.contractId === OTHER_CONTRACT) && envForm.custom.mgmtUcPct.trim() === '') { setEnvError('Indique au moins les frais de gestion annuels des UC (sur ton relevé ou les conditions du contrat).'); return; }
    if (usd && !(rate > 0)) { setEnvError('Indique le taux du jour (dollars pour 1 €) : celui de la BCE n’est pas disponible pour l’instant.'); return; }
    setEnvError(null);
    const env: BrokerEnvelope = {
      id: uid(),
      name: envForm.name.trim(),
      kind: envForm.kind,
      cash: Number(envForm.cash) || 0,
      ...(isContractKind(envForm.kind)
        ? { contract: { presetId: envForm.contractId || OTHER_CONTRACT, mode: envForm.mode || 'libre', fees: envForm.contractId && envForm.contractId !== OTHER_CONTRACT ? feesOf(envForm.contractId, envForm.mode) : customFees(envForm.custom) } }
        : { brokerId: envForm.brokerId }),
      ...(usd ? { currency: 'USD' as const, fxRate: rate } : {}),
    };
    set((p) => ({ ...p, brokerEnvelopes: [...p.brokerEnvelopes, env] }));
    setEnvForm(emptyEnvForm());
    setShowAddEnv(false);
  };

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

  // ── Price refresh ──
  const refreshPrices = async () => {
    if (refreshing || positions.length === 0) return;
    setRefreshing(true);
    setRefreshStatus(null);
    try {
      const { ok, fail } = await refreshAllPrices(state, set);
      setRefreshStatus({ ok, fail, at: Date.now() });
    } catch {
      setRefreshStatus({ ok: 0, fail: positions.length, at: Date.now() });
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
  const flagOf = (p: ComputedPosition): string | null => {
    const h = holdingOf(p);
    const e = exposureOf(h);
    if ((e.sectors[UNKNOWN] ?? 0) >= 50 || (e.countries[UNKNOWN] ?? 0) >= 50) return isFund(h) ? 'composition ?' : 'secteur ?';
    const preset = h && isFund(h) ? (presetById(h.exposure?.presetId) ?? (h.exposure ? undefined : presetFor(h))) : undefined;
    return preset?.caveat ? 'à vérifier' : null;
  };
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
  const money = (v: number, envId?: string, d = 2) => (envId && envOf(envId)?.currency === 'USD' ? usdFmt(v, d) : eur(v, d));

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
              {refreshStatus.ok > 0 ? `${refreshStatus.ok} cours à jour` : ''}{refreshStatus.ok > 0 && refreshStatus.fail > 0 ? ' · ' : ''}{refreshStatus.fail > 0 ? `${refreshStatus.fail} introuvable${refreshStatus.fail > 1 ? 's' : ''}` : ''}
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

      {showAddEnv && (
        <section className={`${card} p-5`}>
          <h2 className="text-[15px] font-semibold text-ink mb-3">Nouveau compte</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="block"><span className="label-cap mb-1.5 block">Nom</span>
              <input type="text" value={envForm.name} onChange={(e) => setEnvForm({ ...envForm, name: e.target.value })} placeholder="Ex. PEA Bourso" className="input-base w-full" /></label>
            <label className="block"><span className="label-cap mb-1.5 block">Type</span>
              <select value={envForm.kind} onChange={(e) => setEnvKind(e.target.value as BrokerEnvelope['kind'])} className="input-base w-full">
                <option>PEA</option><option>CTO</option><option>PEA-PME</option><option>Assurance Vie</option><option>PER</option>
              </select></label>
            {isContractKind(envForm.kind) ? (
              <>
                <label className="block"><span className="label-cap mb-1.5 block">Contrat</span>
                  <select value={envForm.contractId} onChange={(e) => { const p = contractPreset(e.target.value); setEnvForm({ ...envForm, contractId: e.target.value, mode: p?.modes[0].id ?? 'libre' }); }} className="input-base w-full">
                    {presetsFor(envForm.kind).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value={OTHER_CONTRACT}>Autre contrat</option>
                  </select></label>
                {contractPreset(envForm.contractId) && (
                  <label className="block"><span className="label-cap mb-1.5 block">Gestion</span>
                    <select value={envForm.mode} onChange={(e) => setEnvForm({ ...envForm, mode: e.target.value })} className="input-base w-full">
                      {contractPreset(envForm.contractId)!.modes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select></label>
                )}
              </>
            ) : (
              <label className="block"><span className="label-cap mb-1.5 block">Frais de courtage</span>
                <select value={envForm.brokerId} onChange={(e) => setEnvForm({ ...envForm, brokerId: e.target.value })} className="input-base w-full">
                  {Object.values(state.brokerFeeProfiles).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select></label>
            )}
            {allowsUsd(envForm.kind) && (
              <label className="block"><span className="label-cap mb-1.5 block">Devise du compte</span>
                <select value={envForm.currency} onChange={(e) => { const c = e.target.value as 'EUR' | 'USD'; setEnvForm({ ...envForm, currency: c }); if (c === 'USD') void refreshFx(); }} className="input-base w-full">
                  <option value="EUR">€ Euro</option><option value="USD">$ Dollar US</option>
                </select></label>
            )}
            <label className="block"><span className="label-cap mb-1.5 block">Liquidités au départ ({envForm.currency === 'USD' && allowsUsd(envForm.kind) ? '$' : '€'})</span>
              <input type="number" value={envForm.cash} onChange={(e) => setEnvForm({ ...envForm, cash: e.target.value })} placeholder="0" className="input-base w-full" /></label>
            {allowsUsd(envForm.kind) && envForm.currency === 'USD' && !fx && (
              <label className="block"><span className="label-cap mb-1.5 block">Taux du jour : 1 € =</span>
                <input type="number" step="0.0001" value={envForm.fxRate} onChange={(e) => setEnvForm({ ...envForm, fxRate: e.target.value })} placeholder="ex. 1,08" className="input-base w-full" /></label>
            )}
          </div>
          <p className="mt-2 text-xs text-ink-muted">{allowsUsd(envForm.kind)
            ? (envForm.currency === 'USD' ? `Liquidités, ordres et frais en dollars. Le reste de l’appli reste en euros, au taux du jour de la BCE${fx ? ` (1 € = ${fr(fx.usd, 4)} $ le ${fxDateFr(fx.date)})` : ''}.` : 'Euro par défaut ; choisis « Dollar US » si ton courtier tient ce compte en dollars.')
            : `Un ${envForm.kind} est toujours en euros.`}</p>
          {isContractKind(envForm.kind) && (() => {
            const p = contractPreset(envForm.contractId);
            if (!p) {
              const f = (k: keyof ContractFees, label: string) => (
                <label key={k} className="block"><span className="label-cap mb-1.5 block">{label}</span>
                  <input inputMode="decimal" value={envForm.custom[k]} onChange={(e) => setEnvForm({ ...envForm, custom: { ...envForm.custom, [k]: e.target.value } })} placeholder="0" className="input-base num w-full text-right" /></label>
              );
              return (
                <div className="mt-3">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    {f('mgmtUcPct', 'Gestion UC (%/an)')}{f('mgmtEuroPct', 'Fonds € (%/an)')}{f('pilotPct', 'Pilotée (+%/an)')}{f('tradePct', 'ETF/actions (% par op.)')}{f('entryPct', 'Sur versements (%)')}
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">Ces chiffres sont dans les conditions générales ou l’annexe des frais de ton contrat.</p>
                </div>
              );
            }
            const m = p.modes.find((x) => x.id === envForm.mode) ?? p.modes[0];
            return (
              <div className="mt-3 rounded-lg bg-bg-base px-3.5 py-3 text-[13px] text-ink">
                <div>{contractSummary(feesOf(p.id, m.id))}</div>
                <div className="mt-1 text-xs text-ink-muted">{[m.note, p.note, `Source : ${p.source}, relevé le ${p.asOf.split('-').reverse().join('/')}. Modifiable ensuite sur le compte.`].filter(Boolean).join(' ')}</div>
              </div>
            );
          })()}
          {envError && <p className="mt-2 text-sm text-accent-red">{envError}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setShowAddEnv(false)} className="btn-ghost">Annuler</button>
            <button onClick={addEnvelope} className="btn-primary">Créer le compte</button>
          </div>
        </section>
      )}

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
                <th className="py-2 text-right font-normal">Plus-value</th><th className="py-2 text-right font-normal">Total</th></tr></thead>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Vue d’un compte */}
      {viewEnv && (() => {
        const envPositions = envPositionsOf(viewEnv.id);
        const shown = envPositions.filter((p) => lineFilter === 'all' || (lineFilter === 'etf') === isFund(holdingOf(p)));
        const stocks = envPositions.reduce((s, p) => s + p.value, 0);
        const cost = envPositions.reduce((s, p) => s + p.cost, 0);
        const pnl = envPositions.reduce((s, p) => s + p.pnl, 0);
        const usdEnv = viewEnv.currency === 'USD';
        const stocksCcy = envPositions.reduce((s, p) => s + p.qty * (p.priceCcy ?? p.price * envFxRate(viewEnv)), 0);
        const fxEff = envPositions.reduce((s, p) => s + (p.fxEffect ?? 0), 0);
        const taxCfg = state.brokerTaxConfig[viewEnv.kind];
        const pea = peaStatus(viewEnv, taxCfg?.socialContrib ?? state.taxParams.socialContrib);
        const saveEnvName = () => {
          const trimmed = envNameDraft.trim();
          if (trimmed && trimmed !== viewEnv.name) set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, name: trimmed } : en)) }));
          setIsRenamingEnv(false);
        };
        return (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {isRenamingEnv ? (
                <span className="flex items-center gap-2">
                  <input autoFocus value={envNameDraft} onChange={(e) => setEnvNameDraft(e.target.value)} onBlur={saveEnvName}
                    onKeyDown={(e) => { if (e.key === 'Enter') saveEnvName(); if (e.key === 'Escape') setIsRenamingEnv(false); }} className="input-base py-1" />
                </span>
              ) : (
                <span className="text-ink-muted">{viewEnv.kind}</span>
              )}
              {showFees && (isContractKind(viewEnv.kind) ? (() => {
                const c = viewEnv.contract;
                const p = contractPreset(c?.presetId);
                const setContract = (presetId: string, mode: string) => set((s0) => ({ ...s0, brokerEnvelopes: s0.brokerEnvelopes.map((en) => (en.id === viewEnv.id
                  ? { ...en, brokerId: undefined, contract: { presetId, mode, fees: contractPreset(presetId) ? feesOf(presetId, mode) : (en.contract?.fees ?? feesOf('', '')) } } : en)) }));
                return (
                  <>
                    <label className="flex items-center gap-2 text-ink-muted">Contrat
                      <select value={c?.presetId ?? OTHER_CONTRACT} onChange={(e) => setContract(e.target.value, contractPreset(e.target.value)?.modes[0].id ?? 'libre')} className="input-base py-1 text-sm">
                        {presetsFor(viewEnv.kind).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        <option value={OTHER_CONTRACT}>Autre contrat</option>
                      </select>
                    </label>
                    {p && (
                      <label className="flex items-center gap-2 text-ink-muted">Gestion
                        <select value={c?.mode ?? p.modes[0].id} onChange={(e) => setContract(p.id, e.target.value)} className="input-base py-1 text-sm">
                          {p.modes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                        </select>
                      </label>
                    )}
                    <button onClick={() => setFeesDraft(c ? Object.fromEntries(Object.entries(c.fees).map(([k, v]) => [k, String(v).replace('.', ',')])) as Record<keyof ContractFees, string> : { entryPct: '0', mgmtUcPct: '', mgmtEuroPct: '', pilotPct: '0', tradePct: '0' })}
                      className="text-left text-[13px] text-ink-muted hover:text-ink">
                      {c ? contractSummary(c.fees) : 'Frais du contrat à renseigner'} · <span className="font-semibold text-brand">modifier</span>
                    </button>
                    {feesDraft && (
                      <div className="flex w-full flex-wrap items-end gap-2 rounded-lg bg-bg-base p-3">
                        {([['mgmtUcPct', 'Gestion UC %/an'], ['mgmtEuroPct', 'Fonds € %/an'], ['pilotPct', 'Pilotée +%/an'], ['tradePct', 'ETF/actions %'], ['entryPct', 'Versements %']] as [keyof ContractFees, string][]).map(([k, label]) => (
                          <label key={k} className="block w-[120px]"><span className="mb-1 block text-xs text-ink-muted">{label}</span>
                            <input inputMode="decimal" value={feesDraft[k]} onChange={(e) => setFeesDraft({ ...feesDraft, [k]: e.target.value })} className="input-base num w-full py-1 text-right text-sm" /></label>
                        ))}
                        <button onClick={() => setFeesDraft(null)} className="btn-ghost">Annuler</button>
                        <button onClick={() => { const fees = customFees(feesDraft); set((s0) => ({ ...s0, brokerEnvelopes: s0.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, contract: { presetId: en.contract?.presetId ?? OTHER_CONTRACT, mode: en.contract?.mode ?? 'libre', fees } } : en)) })); setFeesDraft(null); }} className="btn-primary">Enregistrer</button>
                      </div>
                    )}
                  </>
                );
              })() : (
                <label className="flex items-center gap-2 text-ink-muted">Courtier
                  <select value={viewEnv.brokerId ?? ''} onChange={(e) => { const brokerId = e.target.value || undefined; set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? { ...en, brokerId } : en)) })); }} className="input-base py-1 text-sm">
                    {Object.values(state.brokerFeeProfiles).map((prof) => <option key={prof.id} value={prof.id}>{prof.name}</option>)}
                  </select>
                </label>
              ))}
              {allowsUsd(viewEnv.kind) && (() => {
                const used = state.brokerOrders.some((o) => o.envelopeId === viewEnv.id);
                return (
                  <label className="flex items-center gap-2 text-ink-muted" title={used ? 'La devise ne peut plus changer une fois des opérations enregistrées.' : undefined}>Devise
                    <select value={viewEnv.currency ?? 'EUR'} disabled={used}
                      onChange={(e) => {
                        const usd = e.target.value === 'USD';
                        const rate = fx?.usd ?? viewEnv.fxRate;
                        if (usd && !rate) return;
                        set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((en) => (en.id === viewEnv.id ? (usd ? { ...en, currency: 'USD' as const, fxRate: rate, cash: +(en.cash * rate!).toFixed(2) } : { ...en, currency: undefined, fxRate: undefined, cash: +(en.cash / envFxRate(en)).toFixed(2) }) : en)) }));
                      }} className="input-base py-1 text-sm disabled:opacity-70">
                      <option value="EUR">€ Euro</option><option value="USD">$ Dollar US</option>
                    </select>
                  </label>
                );
              })()}
              <span className="flex gap-3 sm:ml-auto">
                {isContractKind(viewEnv.kind) && <button onClick={() => setContractImport(viewEnv.id)} className="font-medium text-brand hover:underline">Importer un relevé</button>}
                <button onClick={() => setShowFees((v) => !v)} aria-expanded={showFees} className="font-medium text-brand hover:underline">{showFees ? 'Masquer les frais' : 'Frais du compte'}</button>
                <button onClick={() => { setEnvNameDraft(viewEnv.name); setIsRenamingEnv(true); }} className="font-medium text-brand hover:underline">Renommer</button>
                <button onClick={() => setEnvToDelete(viewEnv)} className="font-medium text-accent-red hover:underline">Supprimer le compte</button>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
              <div className={`${card} px-4 py-4`}>
                <div className="text-[13px] text-ink-muted">Liquidités</div>
                <div className="font-display num mt-1 text-[20px] sm:text-[24px] font-semibold text-ink">{money(viewEnv.cash, viewEnv.id)}</div>
                {usdEnv && <div className="num text-[12.5px] text-ink-muted">≈ {eur(cashEur(viewEnv))}</div>}
                <div className="mt-1.5 flex gap-3 text-[13px] font-semibold text-brand">
                  <button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'deposit' })} className="hover:underline">Déposer</button>
                  <button onClick={() => setShowCashPrompt({ envelopeId: viewEnv.id, mode: 'withdraw' })} disabled={viewEnv.cash <= 0} className="hover:underline disabled:opacity-40">Retirer</button>
                </div>
              </div>
              <div className={`${card} px-4 py-4`}>
                <div className="text-[13px] text-ink-muted">Titres</div>
                <div className="font-display num mt-1 text-[20px] sm:text-[24px] font-semibold text-ink">{usdEnv ? usdFmt(stocksCcy) : eur(stocks)}</div>
                <div className="num mt-1.5 text-[13px] text-ink-muted">{usdEnv && <>≈ {eur(stocks)} · </>}{plural(envPositions.length, 'ligne')} · {eur(cost)} investis</div>
              </div>
              <div className={`${card} px-4 py-4`}>
                <div className="text-[13px] text-ink-muted">Plus-value latente</div>
                <div className={`font-display num mt-1 text-[20px] sm:text-[24px] font-semibold ${envPositions.length ? pnlCls(pnl) : 'text-ink'}`}>{envPositions.length ? signedEur(pnl) : '—'}</div>
                {envPositions.length > 0 && <div className={`num mt-1.5 text-[13px] ${pnlCls(pnl)}`}>{pnl >= 0 ? '▲ +' : '▼ '}{fr(cost ? (pnl / cost) * 100 : 0, 2)}&nbsp;%{usdEnv && Math.abs(fxEff) >= 0.005 && <span className="text-ink-muted"> · dont change {signedEur(fxEff)}</span>}</div>}
              </div>
              <div className={`${card} px-4 py-4`}>
                <div className="text-[13px] text-ink-muted">Fiscalité du {viewEnv.kind}</div>
                {(viewEnv.kind === 'PEA' || viewEnv.kind === 'PEA-PME') ? (
                  <>
                    <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink">Ouvert le
                      <input type="date" value={viewEnv.openedOn ?? ''} max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => { const v = e.target.value || undefined; set((p) => ({ ...p, brokerEnvelopes: p.brokerEnvelopes.map((x) => (x.id === viewEnv.id ? { ...x, openedOn: v } : x)) })); }}
                        className="input-base min-w-0 max-w-full px-2 py-1 text-[13px]" />
                    </label>
                    <div className="mt-1.5 text-[12.5px] text-ink-muted">{pea}</div>
                  </>
                ) : taxedAtSale(viewEnv) && taxCfg ? (
                  <div className="mt-1.5 text-[13px] text-ink">Gains taxés à la vente : <span className="font-semibold">{fr(taxCfg.flatTax + taxCfg.socialContrib, 1)}&nbsp;%</span><div className="text-[12.5px] text-ink-muted">{fr(taxCfg.flatTax, 1)}&nbsp;% d’impôt + {fr(taxCfg.socialContrib, 1)}&nbsp;% de prélèvements sociaux</div></div>
                ) : (
                  <div className="mt-1.5 text-[13px] text-ink-muted">Pas d’impôt tant que l’argent reste dans le {viewEnv.kind}.</div>
                )}
              </div>
            </div>

            <section className={`${card} px-5 py-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-ink">Lignes du {viewEnv.name}</h2>
                <div className="flex gap-1 text-[13px]" role="radiogroup" aria-label="Filtrer">
                  {([['all', 'Tout'], ['etf', 'ETF et fonds'], ['stock', 'Actions']] as const).map(([v, l]) => (
                    <button key={v} role="radio" aria-checked={lineFilter === v} onClick={() => setLineFilter(v)} className={`rounded-md px-2.5 py-1 ${lineFilter === v ? 'bg-bg-hover font-medium text-ink' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
                  ))}
                </div>
              </div>
              {envPositions.length === 0 ? (
                <div className="py-8 text-center text-sm text-ink-muted">
                  Aucune ligne dans ce compte. <button onClick={() => openOrder(viewEnv.id)} className="font-semibold text-brand hover:underline">Enregistrer un premier achat</button>
                </div>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[900px] text-sm num">
                    <thead><tr className="border-b border-line text-left text-xs text-ink-muted">
                      <th className="w-6 py-2 font-normal" aria-label="Ordre" />
                      <th className="py-2 font-normal">Valeur</th><th className="py-2 text-right font-normal">Qté</th>
                      <th className="py-2 text-right font-normal" title="Prix de revient unitaire moyen">Prix moyen</th><th className="py-2 text-right font-normal">Cours</th>
                      <th className="py-2 text-right font-normal">Montant</th><th className="py-2 text-right font-normal">Poids</th><th className="py-2 text-right font-normal">+/-</th>
                      <th className="py-2" aria-label="Actions" />
                    </tr></thead>
                    <tbody>
                      {shown.map((r) => {
                        const flag = flagOf(r);
                        const h = holdingOf(r);
                        return (
                          <tr key={r.ticker} draggable
                            onDragStart={(e) => { setDraggedTicker(r.ticker); e.dataTransfer.effectAllowed = 'move'; }}
                            onDragEnd={() => { setDraggedTicker(null); setDragOverTicker(null); }}
                            onDragOver={(e) => { e.preventDefault(); if (dragOverTicker !== r.ticker) setDragOverTicker(r.ticker); }}
                            onDrop={(e) => { e.preventDefault(); if (draggedTicker && draggedTicker !== r.ticker) reorderPosition(viewEnv.id, draggedTicker, r.ticker); setDraggedTicker(null); setDragOverTicker(null); }}
                            className={`border-b border-line last:border-0 ${draggedTicker === r.ticker ? 'opacity-40' : ''} ${dragOverTicker === r.ticker && draggedTicker && draggedTicker !== r.ticker ? 'bg-bg-hover' : ''}`}>
                            <td className="cursor-grab py-2.5 text-ink-muted" title="Glisser pour réordonner"><GripVertical className="h-4 w-4" /></td>
                            <td className="max-w-[320px] py-2.5 pr-3">
                              <div className="flex items-center gap-2"><span className="truncate font-medium text-ink">{r.name}</span>
                                {r.currency === 'USD' && viewEnv.currency !== 'USD' && <span className="shrink-0 rounded bg-bg-hover px-1.5 py-px text-[10.5px] font-medium text-ink-muted" title="Titre coté en dollars">USD</span>}
                                {flag && <button onClick={() => openEditPosition(r)} className="shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-accent-amber">{flag}</button>}</div>
                              <div className="truncate text-xs text-ink-muted">{[isFund(h) ? (h?.type ?? 'ETF') : 'Action', r.ticker, r.isin].filter(Boolean).join(' · ')}</div>
                            </td>
                            <td className="py-2.5 text-right text-ink">{qty(r.qty)}</td>
                            {r.currency === 'USD' && r.avgCostCcy && r.priceCcy ? (
                              <>
                                <td className="py-2.5 text-right text-ink-muted">{usdFmt(r.avgCostCcy)}<div className="text-xs">{eur(r.avgCost)}</div></td>
                                <td className={`py-2.5 text-right text-ink ${refreshing && !h?.manualPrice ? 'animate-pulse' : ''}`}>{usdFmt(r.priceCcy)}<div className="text-xs text-ink-muted">{eur(r.price)}</div></td>
                              </>
                            ) : (
                              <>
                                <td className="py-2.5 text-right text-ink-muted">{eur(r.avgCost)}</td>
                                <td className={`py-2.5 text-right text-ink ${refreshing && !h?.manualPrice ? 'animate-pulse' : ''}`}>{eur(r.price)}</td>
                              </>
                            )}
                            <td className="py-2.5 text-right font-medium text-ink">{r.currency === 'USD' && r.priceCcy ? <>{usdFmt(r.qty * r.priceCcy)}<div className="text-xs font-normal text-ink-muted">{eur(r.value)}</div></> : eur(r.value)}</td>
                            <td className="py-2.5 text-right text-ink-muted">{fr(stocks ? (r.value / stocks) * 100 : 0, 1)}&nbsp;%</td>
                            <td className={`py-2.5 text-right ${pnlCls(r.pnl)}`}><div className="font-semibold">{r.pnlPct >= 0 ? '▲ +' : '▼ '}{fr(r.pnlPct, 2)}&nbsp;%</div><div className="text-xs">{signedEur(r.pnl)}</div>
                              {r.fxEffect !== undefined && Math.abs(r.fxEffect) >= 0.005 && <div className="text-xs text-ink-muted" title="Part de la plus-value due au dollar depuis l’achat">dont change {signedEur(r.fxEffect)}</div>}</td>
                            <td className="py-2.5 pl-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button onClick={() => openOrder(viewEnv.id, 'buy', r)} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover">Acheter</button>
                                <button onClick={() => openOrder(viewEnv.id, 'sell', r)} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] font-medium text-ink hover:bg-bg-hover">Vendre</button>
                                <RowMenu label={`Plus d’actions pour ${r.name}`} items={[
                                  { label: 'Ajouter un dividende', onClick: () => setDividendFor({ envelopeId: viewEnv.id, ticker: r.ticker, name: r.name }) },
                                  { label: 'Modifier (nom, secteur, composition…)', onClick: () => openEditPosition(r) },
                                  { label: 'Supprimer la ligne', danger: true, onClick: () => setPositionToDelete(r) },
                                ]} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="font-semibold">
                        <td /><td className="py-2.5 text-ink">Total titres</td><td /><td /><td />
                        <td className="py-2.5 text-right text-ink">{eur(stocks)}</td><td className="py-2.5 text-right font-normal text-ink-muted">100&nbsp;%</td>
                        <td className={`py-2.5 text-right ${pnlCls(pnl)}`}>{signedEur(pnl)}</td><td />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        );
      })()}

      {/* Répartitions, dividendes, frais, performance */}
      <Breakdowns state={state} set={set} view={view} viewEnv={viewEnv} positions={positions} scopePositions={scopePositions} scopeCash={scopeCash} holdingOf={holdingOf} envOf={envOf}
        onAddDividend={() => setDividendFor({ envelopeId: '', ticker: '', name: '' })} onImportStatement={(id) => setContractImport(id)} />

      {/* Versements programmés (liste et fenêtre d’ajout) */}
      <DcaSection state={state} set={set} schedules={scopeDca} open={showAddDca} onOpen={() => setShowAddDca(true)} onClose={() => setShowAddDca(false)} />

      {/* Historique */}
      <History orders={scopeOrders} view={view} envelopes={state.brokerEnvelopes} onEdit={openEditOrder} onDelete={deleteOrder} />

      {/* Edit position modal */}
      <Modal open={!!editingPosition} onClose={() => setEditingPosition(null)} title="Modifier la position" maxWidth="max-w-md">
        {editingPosition && (
          <div>
            <p className="text-sm text-ink-muted mb-4">
              Modifier le ticker, le nom et les secteurs pour <span className="font-semibold text-ink">{editingPosition.name}</span> ({editingPosition.ticker}). Les changements s'appliquent à toutes les transactions de cette position.
            </p>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Ticker</span>
              <input type="text" value={editPosForm.ticker} onChange={(e) => setEditPosForm({ ...editPosForm, ticker: e.target.value })}
                placeholder="EPA:AI" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Nom</span>
              <input type="text" value={editPosForm.name} onChange={(e) => setEditPosForm({ ...editPosForm, name: e.target.value })}
                placeholder="Air Liquide" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Code ISIN</span>
              <input type="text" value={editPosForm.isin} onChange={(e) => setEditPosForm({ ...editPosForm, isin: e.target.value.toUpperCase() })}
                placeholder="FR0000120074" maxLength={12} className="input-base w-full" />
            </label>
            <div className="mb-3">
              <ExposureEditor value={editPosForm.draft} onChange={(draft) => setEditPosForm({ ...editPosForm, draft })} isin={editPosForm.isin} name={editPosForm.name} />
            </div>
            {editPosError && (
              <div className="mb-3 rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{editPosError}</div>
            )}
            <div className="flex justify-end gap-2 mt-2">
              <button onClick={() => setEditingPosition(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitEditPosition} className="btn-primary">Enregistrer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit order modal */}
      <Modal open={!!editingOrder} onClose={() => setEditingOrder(null)} title="Modifier l'ordre" maxWidth="max-w-md">
        {editingOrder && (
          <div>
            <p className="text-sm text-ink-muted mb-4">
              Modifier le ticker et le nom pour l'ordre <span className="font-semibold text-ink">{editingOrder.side === 'buy' ? 'Achat' : 'Vente'}</span> du {editingOrder.date}.
            </p>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Ticker</span>
              <input type="text" value={editOrderForm.ticker} onChange={(e) => setEditOrderForm({ ...editOrderForm, ticker: e.target.value })}
                placeholder="EPA:AI" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Nom</span>
              <input type="text" value={editOrderForm.name} onChange={(e) => setEditOrderForm({ ...editOrderForm, name: e.target.value })}
                placeholder="Air Liquide" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-1.5">Code ISIN</span>
              <input type="text" value={editOrderForm.isin} onChange={(e) => setEditOrderForm({ ...editOrderForm, isin: e.target.value.toUpperCase() })}
                placeholder="FR0000120074" maxLength={12} className="input-base w-full" />
            </label>
            {editOrderError && (
              <div className="mb-3 rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{editOrderError}</div>
            )}
            <div className="flex justify-end gap-2 mt-2">
              <button onClick={() => setEditingOrder(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitEditOrder} className="btn-primary">Enregistrer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete position confirmation */}
      <Modal open={!!positionToDelete} onClose={() => setPositionToDelete(null)} title="Supprimer la position" maxWidth="max-w-md">
        {positionToDelete && (() => {
          const env = state.brokerEnvelopes.find((e) => e.id === positionToDelete.envelopeId);
          const posOrders = state.brokerOrders.filter((o) => o.ticker === positionToDelete.ticker && o.envelopeId === positionToDelete.envelopeId && o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
          const netCost = -posOrders.reduce((s, o) => s + orderCashDelta(o), 0);
          return (
            <div>
              <p className="text-sm text-ink-muted">
                Supprimer la position <span className="font-semibold text-ink">{positionToDelete.name}</span> ({positionToDelete.ticker}) ?
              </p>
              <p className="text-xs text-ink-faint mt-2">
                {posOrders.length} transaction{posOrders.length > 1 ? 's' : ''} sera supprimée{posOrders.length > 1 ? 's' : ''} et le cash de l'enveloppe {env?.name ?? ''} sera ajusté de <span className="font-medium text-ink">{env?.currency === 'USD' ? usdFmt(Math.abs(netCost), 0) : eur0(Math.abs(netCost))}</span> ({netCost >= 0 ? 'débit' : 'crédit'}).
              </p>
              <p className="text-xs text-ink-faint mt-2">Cette action est irréversible.</p>
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => setPositionToDelete(null)} className="btn-ghost">Annuler</button>
                <button onClick={confirmDeletePosition} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
              </div>
            </div>
          );
        })()}
      </Modal>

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
