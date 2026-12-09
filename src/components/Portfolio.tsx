import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, TrendingUp, TrendingDown, RefreshCw, CheckCircle2, AlertCircle,
  Wallet, Landmark,
  ChevronDown, ChevronUp, CalendarClock, Pause, Play, ArrowLeft,
  ChevronRight, Building2, X, Pencil, Search, Loader2, ArrowDownToLine, ArrowUpFromLine,
  GripVertical,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import type { AppState, BrokerEnvelope, BrokerFeeProfile, BrokerOrder, OrderSide, Snapshot, DcaSchedule, DcaFrequency } from '@/types';
import { eur, eur0, num, pct, uid } from '@/format';
import { Panel, Pill, Modal } from '@/components/ui';
import { useChartColors } from '@/theme';

const SECTOR_PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#14b8a6', '#f97316', '#06b6d4', '#84cc16',
  '#a855f7', '#eab308', '#6366f1', '#22c55e', '#f43f5e',
  '#0ea5e9', '#d946ef',
];

const PRESET_SECTORS = [
  'Tech', 'Santé', 'Énergie', 'Matériaux', 'Industrie',
  'Environnement', 'Finance', 'Consommation', 'Télécom',
  'Services', 'Immobilier', 'SCPI', 'Obligations', 'ETF',
  'Crypto', 'Or',
];

const PRESET_REGIONS = [
  'France', 'Europe', 'Amérique du Nord', 'Amérique latine',
  'Asie', 'Moyen-Orient', 'Afrique', 'Océanie', 'Monde',
];

const GEO_PALETTE = [
  '#2563eb', '#0891b2', '#059669', '#65a30d', '#ca8a04',
  '#ea580c', '#dc2626', '#9333ea', '#475569',
];

const toggleSector = (sectors: string[], s: string): string[] =>
  sectors.includes(s) ? sectors.filter((x) => x !== s) : [...sectors, s];
import PerformanceChart from '@/components/PerformanceChart';
import { supabase, type SnapshotRow } from '@/supabase';
import { fetchPriceByTicker, fetchPricesBatch } from '@/services/priceService';

interface ComputedPosition {
  ticker: string;
  name: string;
  isin?: string;
  envelopeId: string;
  qty: number;
  avgCost: number;
  price: number;
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number;
  weight: number;
  sectors: string[];
  regions: string[];
  sortOrder: number | null;
}

const ENV_COLORS = ['#3dd68c', '#4d9eff', '#a78bfa', '#f59e0b', '#f43f5e', '#14b8a6'];

export default function Portfolio({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{ ok: number; fail: number; at: number } | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<BrokerOrder | null>(null);
  const [editingOrder, setEditingOrder] = useState<BrokerOrder | null>(null);
  const [editOrderForm, setEditOrderForm] = useState({ ticker: '', name: '', isin: '' });
  const [editOrderError, setEditOrderError] = useState<string | null>(null);
  const [editingPosition, setEditingPosition] = useState<ComputedPosition | null>(null);
  const [editPosForm, setEditPosForm] = useState({ ticker: '', name: '', isin: '', sectors: [] as string[], regions: [] as string[], sectorInput: '', regionInput: '' });
  const [editPosError, setEditPosError] = useState<string | null>(null);
  const [positionToDelete, setPositionToDelete] = useState<ComputedPosition | null>(null);
  const [showAddOrderInEnv, setShowAddOrderInEnv] = useState(false);
  const orderModalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showAddOrderInEnv && orderModalRef.current) {
      orderModalRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showAddOrderInEnv]);
  const [showEnvHistory, setShowEnvHistory] = useState(false);
  const [showTickers, setShowTickers] = useState(false);
  const [draggedTicker, setDraggedTicker] = useState<string | null>(null);
  const [dragOverTicker, setDragOverTicker] = useState<string | null>(null);
  const [envNameDraft, setEnvNameDraft] = useState('');
  const [isRenamingEnv, setIsRenamingEnv] = useState(false);
  const [priceFetch, setPriceFetch] = useState<{ loading: boolean; status: string | null; ok: boolean }>({ loading: false, status: null, ok: false });
  const [envToDelete, setEnvToDelete] = useState<BrokerEnvelope | null>(null);
  const [dcaToDelete, setDcaToDelete] = useState<DcaSchedule | null>(null);
  const [showCashPrompt, setShowCashPrompt] = useState<{ envelopeId: string; mode: 'deposit' | 'withdraw' } | null>(null);
  const [cashPromptAmount, setCashPromptAmount] = useState('');
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const selectedEnv = state.brokerEnvelopes.find((e) => e.id === selectedEnvId) ?? null;
  const cc = useChartColors();

  // ── Computed positions from orders ──
  const positions = useMemo<ComputedPosition[]>(() => {
    const map = new Map<string, ComputedPosition>();

    for (const o of state.brokerOrders) {
      if (o.ticker === 'DEPOT' || o.ticker === 'DCA') continue;
      const key = `${o.ticker}__${o.envelopeId}`;
      let pos = map.get(key);
      if (!pos) {
        pos = { ticker: o.ticker, name: o.name, isin: o.isin, envelopeId: o.envelopeId, qty: 0, avgCost: 0, price: 0, value: 0, cost: 0, pnl: 0, pnlPct: 0, weight: 0, sectors: [], regions: [], sortOrder: null };
        map.set(key, pos);
      }

      if (o.side === 'buy') {
        const newQty = pos.qty + o.qty;
        const newCost = pos.cost + o.qty * o.price + o.fees + (o.ttf || 0);
        pos.avgCost = newQty > 0 ? newCost / newQty : 0;
        pos.qty = newQty;
        pos.cost = newCost;
      } else {
        pos.qty -= o.qty;
        pos.cost = pos.qty > 0 ? pos.avgCost * pos.qty : 0;
      }
    }

    // Apply live prices from holdings (which store the latest price)
    for (const h of state.holdings) {
      for (const pos of map.values()) {
        if (pos.ticker === h.ticker && pos.envelopeId === h.envelopeId) {
          pos.price = h.price || pos.avgCost;
          pos.sectors = h.sectors;
          pos.regions = h.regions ?? [];
          pos.sortOrder = h.sortOrder ?? null;
          if (h.isin) pos.isin = h.isin;
        }
      }
    }
    // Fallback: if no holding price, use avgCost
    for (const pos of map.values()) {
      if (pos.price === 0) pos.price = pos.avgCost;
    }

    const totalValue = Array.from(map.values()).reduce((s, p) => s + Math.max(0, p.qty) * p.price, 0) || 1;
    for (const pos of map.values()) {
      pos.value = Math.max(0, pos.qty) * pos.price;
      pos.pnl = pos.value - pos.cost;
      pos.pnlPct = pos.cost > 0 ? (pos.pnl / pos.cost) * 100 : 0;
      pos.weight = (pos.value / totalValue) * 100;
    }

    return Array.from(map.values()).filter((p) => p.qty > 0.0001);
  }, [state.brokerOrders, state.holdings]);

  const totals = useMemo(() => {
    const stocksValue = positions.reduce((s, p) => s + p.value, 0);
    const stocksCost = positions.reduce((s, p) => s + p.cost, 0);
    const totalCash = state.brokerEnvelopes.reduce((s, e) => s + e.cash, 0);
    const totalValue = stocksValue + totalCash;
    const pnl = stocksValue - stocksCost;
    const pnlPct = stocksCost > 0 ? (pnl / stocksCost) * 100 : 0;
    return { stocksValue, stocksCost, totalCash, totalValue, pnl, pnlPct };
  }, [positions, state.brokerEnvelopes]);

  // ── Allocation pie data ──
  const allocationData = useMemo(() => {
    const slices: { name: string; value: number; color: string }[] = [];
    const stocksValue = positions.reduce((s, p) => s + p.value, 0);
    if (stocksValue > 0) slices.push({ name: 'Actions', value: stocksValue, color: '#3dd68c' });
    for (let i = 0; i < state.brokerEnvelopes.length; i++) {
      const env = state.brokerEnvelopes[i];
      if (env.cash > 0) {
        slices.push({ name: `Cash ${env.name}`, value: env.cash, color: ENV_COLORS[(i + 1) % ENV_COLORS.length] });
      }
    }
    return slices;
  }, [positions, state.brokerEnvelopes]);

  // ── Global sector allocation across all envelopes ──
  const globalSectorData = useMemo(() => {
    const sectorMap = new Map<string, number>();
    for (const p of positions) {
      const cats = p.sectors.length > 0 ? p.sectors : ['Divers'];
      for (const cat of cats) sectorMap.set(cat, (sectorMap.get(cat) ?? 0) + p.value);
    }
    const data = Array.from(sectorMap.entries())
      .map(([name, value]) => ({ name, value, color: SECTOR_PALETTE[0] }))
      .sort((a, b) => b.value - a.value);
    data.forEach((d, i) => { d.color = SECTOR_PALETTE[i % SECTOR_PALETTE.length]; });
    return data;
  }, [positions]);

  // ── Global geographic allocation across all envelopes ──
  const globalGeoData = useMemo(() => {
    const geoMap = new Map<string, number>();
    for (const p of positions) {
      const regs = p.regions.length > 0 ? p.regions : ['Non spécifié'];
      for (const r of regs) geoMap.set(r, (geoMap.get(r) ?? 0) + p.value);
    }
    const data = Array.from(geoMap.entries())
      .map(([name, value]) => ({ name, value, color: GEO_PALETTE[0] }))
      .sort((a, b) => b.value - a.value);
    data.forEach((d, i) => { d.color = GEO_PALETTE[i % GEO_PALETTE.length]; });
    return data;
  }, [positions]);

  // ── Order form state ──
  const [orderForm, setOrderForm] = useState({
    side: 'buy' as OrderSide,
    date: new Date().toISOString().slice(0, 10),
    ticker: '',
    name: '',
    isin: '',
    qty: '',
    price: '',
    envelopeId: '',
    fees: '',
    autoFees: true,
    autoTtf: true,
    ttf: '',
    sectors: [] as string[],
    regions: [] as string[],
    sectorInput: '',
    regionInput: '',
    isBoursoEtf: false,
    brokerId: '' as string,
  });

  const computeAutoFees = (qty: number, price: number, brokerId?: string, isBoursoEtf = false) => {
    const profile = brokerId ? state.brokerFeeProfiles[brokerId] : null;
    if (!profile) return 0;
    const amount = qty * price;
    const tiers = isBoursoEtf && profile.etfTiers?.length ? profile.etfTiers : profile.tiers;
    if (!tiers.length) return 0;
    let tier = tiers[tiers.length - 1];
    for (const t of tiers) {
      if (amount <= t.upTo) { tier = t; break; }
    }
    let fee: number;
    if (amount <= tier.upTo) {
      fee = tier.fixedFee;
    } else {
      fee = tier.fixedFee + (amount * tier.pctAfter / 100);
    }
    if (tier.minFee && fee < tier.minFee) return tier.minFee;
    return fee;
  };

  const computeAutoTtf = (qty: number, price: number, brokerId?: string, side: OrderSide = 'buy', isBoursoEtf = false) => {
    if (side === 'sell') return 0;
    if (isBoursoEtf) return 0;
    const profile = brokerId ? state.brokerFeeProfiles[brokerId] : null;
    if (!profile) return 0;
    return qty * price * profile.ttfRate / 100;
  };

  const [orderError, setOrderError] = useState<string | null>(null);

  const lookupPrice = async () => {
    const ticker = orderForm.ticker.trim().toUpperCase();
    if (!ticker) {
      setPriceFetch({ loading: false, status: 'Saisir un ticker pour rechercher le cours.', ok: false });
      return;
    }
    setPriceFetch({ loading: true, status: null, ok: false });
    try {
      const best = await fetchPriceByTicker(ticker);
      if (best) {
        setOrderForm((f) => ({
          ...f,
          price: String(best.price),
          name: best.name || f.name,
          isin: f.isin.trim() || best.isin || '',
        }));
        setPriceFetch({ loading: false, status: `Cours trouvé: ${best.price} ${best.currency ?? ''}${best.name ? ' · ' + best.name : ''}`, ok: true });
      } else {
        setPriceFetch({ loading: false, status: 'Cours introuvable. Saisissez le prix manuellement.', ok: false });
      }
    } catch {
      setPriceFetch({ loading: false, status: 'Erreur réseau. Saisissez le prix manuellement.', ok: false });
    }
  };

  // Auto-fetch price based solely on the ticker. The ISIN is metadata only
  // and never triggers a price lookup.
  useEffect(() => {
    const ticker = orderForm.ticker.trim().toUpperCase();
    if (!ticker) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const q = await fetchPriceByTicker(ticker);
        if (cancelled) return;
        if (q) {
          setOrderForm((f) => f.ticker.trim().toUpperCase() === ticker ? {
            ...f,
            price: String(q.price),
            name: q.name || f.name,
            isin: f.isin.trim() || q.isin || '',
          } : f);
          setPriceFetch({ loading: false, status: `Cours auto: ${q.price} ${q.currency ?? ''}${q.name ? ' · ' + q.name : ''}`, ok: true });
        }
      } catch {
        // silent — user can still search manually
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(t); };
  }, [orderForm.ticker]);

  const submitOrder = async () => {
    const qty = Number(orderForm.qty);
    const price = Number(orderForm.price);
    const env = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId);
    const orderBrokerId = orderForm.brokerId || env?.brokerId;
    const fees = orderForm.autoFees ? computeAutoFees(qty, price, orderBrokerId, orderForm.isBoursoEtf) : (Number(orderForm.fees) || 0);
    const ttf = orderForm.autoTtf ? computeAutoTtf(qty, price, orderBrokerId, orderForm.side, orderForm.isBoursoEtf) : (Number(orderForm.ttf) || 0);

    if (!orderForm.ticker.trim() && !orderForm.isin.trim()) { setOrderError('Veuillez saisir un ticker ou un code ISIN.'); return; }
    if (!qty || qty <= 0) { setOrderError('Veuillez saisir une quantité valide.'); return; }
    if (!price || price <= 0) { setOrderError('Veuillez saisir un prix valide.'); return; }
    if (!orderForm.envelopeId) { setOrderError('Veuillez sélectionner une enveloppe.'); return; }
    if (!env) { setOrderError('Enveloppe introuvable.'); return; }

    const amount = qty * price + fees + ttf;

    if (orderForm.side === 'buy' && amount > env.cash) {
      setOrderError(`Cash insuffisant sur ${env.name}. Disponible: ${eur0(env.cash)}, requis: ${eur0(amount)}`);
      return;
    }
    setOrderError(null);

    // Flush any pending custom sector/region text inputs
    const pendingSector = orderForm.sectorInput.trim();
    const pendingRegion = orderForm.regionInput.trim();
    const finalSectors = pendingSector && !orderForm.sectors.includes(pendingSector)
      ? [...orderForm.sectors, pendingSector] : orderForm.sectors;
    const finalRegions = pendingRegion && !orderForm.regions.includes(pendingRegion)
      ? [...orderForm.regions, pendingRegion] : orderForm.regions;

    const order: BrokerOrder = {
      id: uid(),
      date: orderForm.date,
      side: orderForm.side,
      ticker: (orderForm.ticker.trim() || orderForm.isin.trim()).toUpperCase(),
      name: orderForm.name.trim() || orderForm.ticker.trim().toUpperCase() || orderForm.isin.trim().toUpperCase(),
      isin: orderForm.isin.trim().toUpperCase() || undefined,
      qty,
      price,
      envelopeId: orderForm.envelopeId,
      fees,
      ttf,
    };

    set((p) => {
      const newEnvelopes = p.brokerEnvelopes.map((e) => {
        if (e.id !== orderForm.envelopeId) return e;
        if (orderForm.side === 'buy') return { ...e, cash: e.cash - amount };
        return { ...e, cash: e.cash + qty * price - fees };
      });

      // Also update or create a holding for live price tracking
      const ticker = order.ticker;
      const existingHoldingIdx = p.holdings.findIndex((h) => h.ticker === ticker && h.envelopeId === orderForm.envelopeId);
      let newHoldings = [...p.holdings];
      if (existingHoldingIdx >= 0) {
        const existing = newHoldings[existingHoldingIdx];
        const hasNewSectors = finalSectors.length > 0;
        let mergedSectors: string[];
        if (hasNewSectors) {
          const combined = Array.from(new Set([...existing.sectors, ...finalSectors]));
          mergedSectors = combined.filter((s) => s !== 'Divers');
          if (mergedSectors.length === 0) mergedSectors = ['Divers'];
        } else {
          mergedSectors = existing.sectors;
        }
        const mergedRegions = finalRegions.length > 0
          ? Array.from(new Set([...(existing.regions ?? []), ...finalRegions]))
          : (existing.regions ?? []);
        newHoldings[existingHoldingIdx] = { ...existing, price, sectors: mergedSectors, regions: mergedRegions, isin: order.isin || existing.isin };
      } else {
        const envCount = newHoldings.filter((h) => h.envelopeId === orderForm.envelopeId).length;
        newHoldings.push({
          id: uid(),
          name: order.name,
          ticker,
          isin: order.isin,
          sectors: (finalSectors.length > 0 ? finalSectors : ['Divers']) as string[],
          regions: finalRegions.length > 0 ? finalRegions : [],
          type: 'Action' as const,
          qty: orderForm.side === 'buy' ? qty : 0,
          pru: price,
          price,
          dividend: 0,
          envelopeId: orderForm.envelopeId,
          sortOrder: envCount,
        });
      }

      return {
        ...p,
        brokerOrders: [...p.brokerOrders, order].sort((a, b) => b.date.localeCompare(a.date)),
        brokerEnvelopes: newEnvelopes,
        holdings: newHoldings,
      };
    });

    setOrderForm({
      side: 'buy',
      date: new Date().toISOString().slice(0, 10),
      ticker: '',
      name: '',
      isin: '',
      qty: '',
      price: '',
      envelopeId: '',
      fees: '',
      autoFees: true,
      autoTtf: true,
      ttf: '',
      sectors: [],
      regions: [],
      sectorInput: '',
      regionInput: '',
      isBoursoEtf: false,
      brokerId: '',
    });
    setShowAddOrderInEnv(false);

    // Auto-fetch live price based on the ticker only (ISIN is metadata)
    try {
      const q = await fetchPriceByTicker(order.ticker);
      if (q) {
        set((p) => ({
          ...p,
          holdings: p.holdings.map((h) =>
            h.ticker === order.ticker && h.envelopeId === orderForm.envelopeId
              ? { ...h, price: q.price, name: q.name || h.name, isin: h.isin || q.isin }
              : h,
          ),
        }));
      }
    } catch {
      // silent
    }
  };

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

  const confirmDeleteOrder = () => {
    const order = orderToDelete;
    if (!order) return;
    const id = order.id;
    set((p) => {
      const newEnvelopes = p.brokerEnvelopes.map((e) => {
        if (e.id !== order.envelopeId) return e;
        const isCashFlow = order.ticker === 'DEPOT' || order.ticker === 'DCA';
        const amount = order.qty * order.price + order.fees + (order.ttf || 0);
        if (isCashFlow) return { ...e, cash: e.cash - order.qty * order.price };
        if (order.side === 'buy') return { ...e, cash: e.cash + amount };
        return { ...e, cash: e.cash - order.qty * order.price + order.fees };
      });
      return {
        ...p,
        brokerOrders: p.brokerOrders.filter((o) => o.id !== id),
        brokerEnvelopes: newEnvelopes,
      };
    });
    setOrderToDelete(null);
  };

  const openEditPosition = (pos: ComputedPosition) => {
    const holding = state.holdings.find((h) => h.ticker === pos.ticker && h.envelopeId === pos.envelopeId);
    setEditingPosition(pos);
    setEditPosForm({ ticker: pos.ticker, name: pos.name, isin: pos.isin ?? '', sectors: holding?.sectors ?? pos.sectors ?? [], regions: holding?.regions ?? pos.regions ?? [], sectorInput: '', regionInput: '' });
    setEditPosError(null);
  };

  const submitEditPosition = () => {
    if (!editingPosition) return;
    if (!editPosForm.ticker.trim()) { setEditPosError('Veuillez saisir un ticker.'); return; }
    const newTicker = editPosForm.ticker.trim().toUpperCase();
    const newName = editPosForm.name.trim() || newTicker;
    const oldTicker = editingPosition.ticker;
    const envId = editingPosition.envelopeId;
    // Flush any pending custom sector/region text
    const pendingS = editPosForm.sectorInput.trim();
    const pendingR = editPosForm.regionInput.trim();
    const allSectors = pendingS && !editPosForm.sectors.includes(pendingS) ? [...editPosForm.sectors, pendingS] : editPosForm.sectors;
    const allRegions = pendingR && !editPosForm.regions.includes(pendingR) ? [...editPosForm.regions, pendingR] : editPosForm.regions;
    const newSectors = allSectors.length > 0 ? allSectors : ['Divers'];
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
            sectors: newSectors,
            regions: allRegions.length > 0 ? allRegions : [],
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
    set((p) => {
      const env = p.brokerEnvelopes.find((e) => e.id === envelopeId);
      const posOrders = p.brokerOrders.filter((o) => o.ticker === ticker && o.envelopeId === envelopeId && o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
      const netCost = posOrders.reduce((s, o) => {
        if (o.side === 'buy') return s + o.qty * o.price + o.fees + (o.ttf || 0);
        return s - o.qty * o.price - o.fees;
      }, 0);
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
  const [envForm, setEnvForm] = useState({ name: '', kind: 'PEA' as BrokerEnvelope['kind'], cash: '', brokerId: 'boursobank_decouverte' });

  const addEnvelope = () => {
    if (!envForm.name.trim()) return;
    const env: BrokerEnvelope = {
      id: uid(),
      name: envForm.name.trim(),
      kind: envForm.kind,
      cash: Number(envForm.cash) || 0,
      brokerId: envForm.brokerId,
    };
    set((p) => ({ ...p, brokerEnvelopes: [...p.brokerEnvelopes, env] }));
    setEnvForm({ name: '', kind: 'PEA', cash: '', brokerId: 'boursobank_decouverte' });
    setShowAddEnv(false);
  };

  const deleteEnvelope = (id: string) => {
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
          side: 'buy' as OrderSide,
          ticker: 'DEPOT',
          name: delta > 0 ? 'Apport rapide' : 'Retrait rapide',
          qty: 1,
          price: Math.abs(delta),
          envelopeId,
          fees: 0,
          ttf: 0,
        },
      ].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  // ── DCA schedules ──
  const [showAddDca, setShowAddDca] = useState(false);
  const [dcaForm, setDcaForm] = useState({
    envelopeId: '',
    amount: '',
    frequency: 'monthly' as DcaFrequency,
    dayOfMonth: '1',
  });

  const addDcaSchedule = () => {
    const amount = Number(dcaForm.amount);
    const dayOfMonth = Number(dcaForm.dayOfMonth);
    if (!dcaForm.envelopeId || !amount || amount <= 0) return;
    const schedule: DcaSchedule = {
      id: uid(),
      envelopeId: dcaForm.envelopeId,
      amount,
      frequency: dcaForm.frequency,
      dayOfMonth: Math.min(Math.max(dayOfMonth || 1, 1), 28),
      active: true,
      lastRun: null,
    };
    set((p) => ({ ...p, dcaSchedules: [...p.dcaSchedules, schedule] }));
    setDcaForm({ envelopeId: '', amount: '', frequency: 'monthly', dayOfMonth: '1' });
    setShowAddDca(false);
  };

  const toggleDcaSchedule = (id: string) => {
    set((p) => ({
      ...p,
      dcaSchedules: p.dcaSchedules.map((d) => d.id === id ? { ...d, active: !d.active } : d),
    }));
  };

  const deleteDcaSchedule = (id: string) => {
    set((p) => ({ ...p, dcaSchedules: p.dcaSchedules.filter((d) => d.id !== id) }));
    setDcaToDelete(null);
  };

  const processDcaSchedules = () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const currentDay = today.getDate();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    set((p) => {
      let changed = false;
      let newCash = p.brokerEnvelopes.map((e) => ({ ...e }));
      let newOrders = [...p.brokerOrders];
      const newSchedules = p.dcaSchedules.map((d) => {
        if (!d.active) return d;
        const env = p.brokerEnvelopes.find((e) => e.id === d.envelopeId);
        if (!env) return d;

        let shouldRun = false;
        if (d.frequency === 'monthly') {
          if (currentDay >= d.dayOfMonth) {
            if (!d.lastRun) {
              shouldRun = true;
            } else {
              const last = new Date(d.lastRun + 'T00:00:00');
              const lastMonth = last.getMonth();
              const lastYear = last.getFullYear();
              if (lastYear < currentYear || (lastYear === currentYear && lastMonth < currentMonth)) {
                shouldRun = true;
              }
            }
          }
        } else {
          if (!d.lastRun) {
            shouldRun = true;
          } else {
            const last = new Date(d.lastRun + 'T00:00:00');
            const daysSince = Math.floor((today.getTime() - last.getTime()) / 86400000);
            if (daysSince >= 7) shouldRun = true;
          }
        }

        if (shouldRun) {
          changed = true;
          newCash = newCash.map((e) =>
            e.id === d.envelopeId ? { ...e, cash: e.cash + d.amount } : e,
          );
          newOrders.push({
            id: uid(),
            date: todayStr,
            side: 'buy' as OrderSide,
            ticker: 'DCA',
            name: `Versement ${d.frequency === 'monthly' ? 'mensuel' : 'hebdo.'}`,
            qty: 1,
            price: d.amount,
            envelopeId: d.envelopeId,
            fees: 0,
            ttf: 0,
          });
          return { ...d, lastRun: todayStr };
        }
        return d;
      });

      if (!changed) return p;
      newOrders.sort((a, b) => b.date.localeCompare(a.date));
      return { ...p, brokerEnvelopes: newCash, brokerOrders: newOrders, dcaSchedules: newSchedules };
    });
  };

  useEffect(() => { processDcaSchedules(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // ── Price refresh ──
  const refreshPrices = async () => {
    if (refreshing || positions.length === 0) return;
    setRefreshing(true);
    setRefreshStatus(null);
    try {
      const quoteMap = await fetchPricesBatch(positions.map((p) => ({ ticker: p.ticker })));
      let ok = 0;
      let fail = 0;
      set((p) => ({
        ...p,
        holdings: p.holdings.map((h) => {
          const match = quoteMap.get(h.ticker);
          if (match && typeof match.price === 'number' && match.price > 0) {
            ok++;
            if (h.manualPrice) return h;
            return { ...h, price: match.price, name: match.name || h.name };
          }
          fail++;
          return h;
        }),
      }));
      setRefreshStatus({ ok, fail, at: Date.now() });
    } catch {
      setRefreshStatus({ ok: 0, fail: positions.length, at: Date.now() });
    } finally {
      setRefreshing(false);
    }
  };

  // ── Snapshots from DB ──
  const [dbSnapshots, setDbSnapshots] = useState<Snapshot[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('portfolio_snapshots')
        .select('snap_date, total_value, total_cost, dividends_annual')
        .order('snap_date', { ascending: true });
      if (cancelled || error) return;
      const mapped: Snapshot[] = (data as SnapshotRow[]).map((r) => ({
        date: r.snap_date,
        value: Number(r.total_value),
        cost: Number(r.total_cost),
      }));
      setDbSnapshots(mapped);
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="space-y-5">
      {/* Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card p-4">
          <span className="label-cap">Valeur Totale</span>
          <div className="num text-2xl font-bold text-ink mt-1">{eur0(totals.totalValue)}</div>
          <div className="text-xs text-ink-faint mt-1">Actions + Cash</div>
        </div>
        <div className="card p-4">
          <span className="label-cap">Valeur Actions</span>
          <div className="num text-2xl font-bold text-ink mt-1">{eur0(totals.stocksValue)}</div>
          <div className="text-xs text-ink-faint mt-1">{positions.length} positions</div>
        </div>
        <div className="card p-4">
          <span className="label-cap">Cash Disponible</span>
          <div className="num text-2xl font-bold text-accent-blue mt-1">{eur0(totals.totalCash)}</div>
          <div className="text-xs text-ink-faint mt-1">{state.brokerEnvelopes.length} enveloppes</div>
        </div>
        <div className="card p-4">
          <span className="label-cap">Plus-value latente</span>
          <div className={`num text-2xl font-bold mt-1 ${totals.pnl >= 0 ? 'text-brand' : 'text-accent-red'}`}>
            {totals.pnl >= 0 ? '+' : ''}{eur(totals.pnl)}
          </div>
        </div>
        <div className={`card p-4 ${totals.pnl >= 0 ? 'shadow-glow' : ''}`}>
          <span className="label-cap">Performance</span>
          <div className={`num text-2xl font-bold mt-1 ${totals.pnl >= 0 ? 'text-brand' : 'text-accent-red'}`}>
            {pct(totals.pnlPct)}
          </div>
        </div>
      </div>

      {/* Envelopes */}
      <div className="grid grid-cols-1 gap-4">
        {/* Envelopes */}
        <Panel
          title="Enveloppes & Cash"
          subtitle="Comptes de courtage et liquidités"
          right={
            <div className="flex items-center gap-2">
              {refreshStatus && (
                <span className="text-xs text-ink-faint flex items-center gap-1">
                  {refreshStatus.ok > 0 && <CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
                  {refreshStatus.fail > 0 && refreshStatus.ok === 0 && <AlertCircle className="h-3.5 w-3.5 text-accent-red" />}
                  {refreshStatus.ok > 0 ? `${refreshStatus.ok} mis à jour` : ''}
                  {refreshStatus.ok > 0 && refreshStatus.fail > 0 ? ' · ' : ''}
                  {refreshStatus.fail > 0 ? `${refreshStatus.fail} échoués` : ''}
                </span>
              )}
              <button onClick={refreshPrices} disabled={refreshing || positions.length === 0} className="btn-ghost text-xs" title="Actualiser les cours">
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{refreshing ? 'Actualisation…' : 'Actualiser les cours'}</span>
              </button>
              <button onClick={() => setShowAddDca((s) => !s)} className="btn-ghost text-xs">
                <CalendarClock className="h-3.5 w-3.5" /> DCA
              </button>
              <button onClick={() => setShowAddEnv((s) => !s)} className="btn-ghost text-xs">
                <Plus className="h-3.5 w-3.5" /> Enveloppe
              </button>
            </div>
          }
          bodyClass="p-4"
        >
          {showAddEnv && (
            <div className="mb-4 rounded-lg border border-line bg-bg-panel p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1.5">Nom</span>
                  <input type="text" value={envForm.name} onChange={(e) => setEnvForm({ ...envForm, name: e.target.value })}
                    placeholder="Ex: PEA Secondaire" className="input-base w-full" />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Type</span>
                  <select value={envForm.kind} onChange={(e) => setEnvForm({ ...envForm, kind: e.target.value as BrokerEnvelope['kind'] })} className="input-base w-full">
                    <option>PEA</option>
                    <option>CTO</option>
                    <option>PEA-PME</option>
                    <option>Assurance Vie</option>
                    <option>PER</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Courtier</span>
                  <select value={envForm.brokerId} onChange={(e) => setEnvForm({ ...envForm, brokerId: e.target.value })} className="input-base w-full">
                    {Object.values(state.brokerFeeProfiles).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label-cap block mb-1.5">Cash initial (€)</span>
                  <input type="number" value={envForm.cash} onChange={(e) => setEnvForm({ ...envForm, cash: e.target.value })}
                    placeholder="0" className="input-base w-full" />
                </label>
              </div>
              <div className="flex justify-end gap-2 mt-3">
                <button onClick={() => setShowAddEnv(false)} className="btn-ghost">Annuler</button>
                <button onClick={addEnvelope} className="btn-primary"><Plus className="h-4 w-4" /> Créer</button>
              </div>
            </div>
          )}

          {state.brokerEnvelopes.length === 0 ? (
            <div className="py-8 text-center text-ink-faint text-sm">
              Aucune enveloppe. Créez-en une pour commencer à investir.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line-soft text-ink-faint">
                    <th className="text-left font-semibold uppercase text-[10px] tracking-wider py-2 pl-2">Enveloppe</th>
                    <th className="text-right font-semibold uppercase text-[10px] tracking-wider py-2 w-28">Cash</th>
                    <th className="text-right font-semibold uppercase text-[10px] tracking-wider py-2 w-28">Actions</th>
                    <th className="text-right font-semibold uppercase text-[10px] tracking-wider py-2 w-28">Perf.</th>
                    <th className="text-right font-semibold uppercase text-[10px] tracking-wider py-2 w-28">Total</th>
                    <th className="w-20 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {state.brokerEnvelopes.map((env) => {
                    const envPositions = positions.filter((p) => p.envelopeId === env.id);
                    const envStocksValue = envPositions.reduce((s, p) => s + p.value, 0);
                    const envTotal = envStocksValue + env.cash;
                    const envDca = state.dcaSchedules.filter((d) => d.envelopeId === env.id);
                    const envPnl = envPositions.reduce((s, p) => s + p.pnl, 0);
                    const envCost = envPositions.reduce((s, p) => s + p.cost, 0);
                    const envPnlPct = envCost > 0 ? (envPnl / envCost) * 100 : 0;
                    return (
                      <tr key={env.id} className="border-b border-line-soft hover:bg-bg-hover transition group">
                        <td className="py-2 pl-2">
                          <button onClick={() => setSelectedEnvId(env.id)} className="flex items-center gap-2.5 text-left hover:opacity-80 transition min-w-0">
                            <div className="grid h-7 w-7 place-items-center rounded-lg bg-accent-blue/10 border border-accent-blue/30 shrink-0">
                              <Landmark className="h-3.5 w-3.5 text-accent-blue" />
                            </div>
                            <div className="min-w-0 overflow-hidden">
                              <div className="text-sm font-semibold text-ink flex items-center gap-1 whitespace-nowrap">
                                <span className="truncate">{env.name}</span>
                                <ChevronRight className="h-3 w-3 text-ink-faint shrink-0" />
                              </div>
                              <div className="text-[11px] text-ink-faint whitespace-nowrap">{env.kind} · {envPositions.length} pos.</div>
                            </div>
                          </button>
                          {envDca.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {envDca.map((d) => (
                                <span key={d.id} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border ${d.active ? 'bg-brand-glow/50 text-brand border-brand/20' : 'bg-bg-panel text-ink-faint border-line-soft'}`}>
                                  <CalendarClock className="h-2.5 w-2.5" />
                                  {d.frequency === 'monthly' ? `le ${d.dayOfMonth}` : 'chaque sem.'} · {eur0(d.amount)}
                                  <button onClick={() => toggleDcaSchedule(d.id)} className="hover:text-ink transition" title={d.active ? 'Mettre en pause' : 'Reprendre'}>
                                    {d.active ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                                  </button>
                                  <button onClick={() => setDcaToDelete(d)} className="hover:text-accent-red transition">
                                    <Trash2 className="h-2.5 w-2.5" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 text-right align-top">
                          <div className="num text-sm font-semibold text-accent-blue">{eur0(env.cash)}</div>
                          <div className="flex justify-end gap-1 mt-1">
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setShowCashPrompt({ envelopeId: env.id, mode: 'deposit' }); }}
                              className="btn-ghost text-[10px] px-1.5 py-0.5 text-brand hover:bg-brand/10 border border-brand/20"
                              title="Déposer"
                            >
                              <ArrowDownToLine className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setShowCashPrompt({ envelopeId: env.id, mode: 'withdraw' }); }}
                              className="btn-ghost text-[10px] px-1.5 py-0.5 text-accent-amber hover:bg-accent-amber/10 border border-accent-amber/20"
                              title="Retirer"
                              disabled={env.cash <= 0}
                            >
                              <ArrowUpFromLine className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="num py-2 text-right text-sm font-semibold text-ink align-middle">{eur0(envStocksValue)}</td>
                        <td className="num py-2 text-right align-middle">
                          <div className={`text-sm font-semibold ${envPnl >= 0 ? 'text-brand' : 'text-accent-red'}`}>{envPnl >= 0 ? '+' : ''}{eur0(envPnl)}</div>
                          <div className={`text-[10px] ${envPnlPct >= 0 ? 'text-brand' : 'text-accent-red'}`}>{envPnlPct >= 0 ? '+' : ''}{envPnlPct.toFixed(1)}%</div>
                        </td>
                        <td className="num py-2 text-right text-sm font-bold text-ink align-middle">{eur0(envTotal)}</td>
                        <td className="py-2 pr-2 text-right align-middle">
                          <button onClick={() => setEnvToDelete(env)} className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red p-1">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Allocation pies — full width, 3 on one line */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Panel title="Allocation" subtitle="Actions vs Cash" bodyClass="p-4 flex-1 flex flex-col" className="flex-1">
            {allocationData.length === 0 ? (
              <div className="flex-1 grid place-items-center text-ink-faint text-sm">Aucune donnée</div>
            ) : (
              <div className="flex flex-col items-center flex-1 min-h-0">
                <div className="w-full flex-1 min-h-[140px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={allocationData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                        innerRadius={40} outerRadius={70} paddingAngle={2} stroke={cc.pieStroke} strokeWidth={2}>
                        {allocationData.map((d, i) => (
                          <Cell key={i} fill={d.color} stroke={cc.pieStroke} strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: cc.bg, border: `1px solid ${cc.grid}`, borderRadius: 8, fontSize: 12, color: cc.text }}
                        formatter={(v, n) => [eur0(Number(v)), String(n)]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 w-full mt-2">
                  {allocationData.map((d) => {
                    const total = allocationData.reduce((s, x) => s + x.value, 0) || 1;
                    const pctVal = (d.value / total) * 100;
                    return (
                      <div key={d.name} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
                        <span className="text-xs text-ink flex-1 truncate">{d.name}</span>
                        <span className="num text-xs font-semibold text-ink">{eur0(d.value)}</span>
                        <span className="num text-[11px] text-ink-faint w-12 text-right">{pctVal.toFixed(1)}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Secteurs" subtitle="Allocation par catégorie" bodyClass="p-4 flex-1 flex flex-col" className="flex-1">
            {globalSectorData.length === 0 ? (
              <div className="flex-1 grid place-items-center text-ink-faint text-sm">Aucune donnée</div>
            ) : (
              <div className="flex flex-col items-center flex-1 min-h-0">
                <div className="w-full flex-1 min-h-[140px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={globalSectorData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                        innerRadius={40} outerRadius={70} paddingAngle={2} stroke={cc.pieStroke} strokeWidth={2}>
                        {globalSectorData.map((d, i) => (
                          <Cell key={i} fill={d.color} stroke={cc.pieStroke} strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: cc.bg, border: `1px solid ${cc.grid}`, borderRadius: 8, fontSize: 12, color: cc.text }}
                        formatter={(v, n) => [eur0(Number(v)), String(n)]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 w-full mt-2 max-h-[120px] overflow-y-auto">
                  {globalSectorData.map((d) => {
                    const total = globalSectorData.reduce((s, x) => s + x.value, 0) || 1;
                    const pctVal = (d.value / total) * 100;
                    return (
                      <div key={d.name} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
                        <span className="text-xs text-ink flex-1 truncate">{d.name}</span>
                        <span className="num text-xs font-semibold text-ink">{eur0(d.value)}</span>
                        <span className="num text-[11px] text-ink-faint w-12 text-right">{pctVal.toFixed(1)}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Régions" subtitle="Exposition géographique" bodyClass="p-4 flex-1 flex flex-col" className="flex-1">
            {globalGeoData.length === 0 ? (
              <div className="flex-1 grid place-items-center text-ink-faint text-sm">Aucune donnée</div>
            ) : (
              <div className="flex flex-col items-center flex-1 min-h-0">
                <div className="w-full flex-1 min-h-[140px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={globalGeoData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                        innerRadius={40} outerRadius={70} paddingAngle={2} stroke={cc.pieStroke} strokeWidth={2}>
                        {globalGeoData.map((d, i) => (
                          <Cell key={i} fill={d.color} stroke={cc.pieStroke} strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: cc.bg, border: `1px solid ${cc.grid}`, borderRadius: 8, fontSize: 12, color: cc.text }}
                        formatter={(v, n) => [eur0(Number(v)), String(n)]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 w-full mt-2 max-h-[120px] overflow-y-auto">
                  {globalGeoData.map((d) => {
                    const total = globalGeoData.reduce((s, x) => s + x.value, 0) || 1;
                    const pctVal = (d.value / total) * 100;
                    return (
                      <div key={d.name} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
                        <span className="text-xs text-ink flex-1 truncate">{d.name}</span>
                        <span className="num text-xs font-semibold text-ink">{eur0(d.value)}</span>
                        <span className="num text-[11px] text-ink-faint w-12 text-right">{pctVal.toFixed(1)}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Panel>
        </div>

      {/* DCA schedule modal */}
      <Modal open={showAddDca} onClose={() => setShowAddDca(false)} title="Versement programmé (DCA)" maxWidth="max-w-lg">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label-cap block mb-1.5">Compte cible</span>
            <select value={dcaForm.envelopeId} onChange={(e) => setDcaForm({ ...dcaForm, envelopeId: e.target.value })} className="input-base w-full">
              <option value="">—</option>
              {state.brokerEnvelopes.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label-cap block mb-1.5">Montant</span>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-sm pointer-events-none">€</span>
              <input type="number" value={dcaForm.amount} onChange={(e) => setDcaForm({ ...dcaForm, amount: e.target.value })}
                placeholder="100" className="input-base w-full pl-7" />
            </div>
          </label>
          <label className="block">
            <span className="label-cap block mb-1.5">Fréquence</span>
            <select value={dcaForm.frequency} onChange={(e) => setDcaForm({ ...dcaForm, frequency: e.target.value as DcaFrequency })} className="input-base w-full">
              <option value="monthly">Mensuel</option>
              <option value="weekly">Hebdomadaire</option>
            </select>
          </label>
          {dcaForm.frequency === 'monthly' && (
            <label className="block">
              <span className="label-cap block mb-1.5">Jour du mois</span>
              <select value={dcaForm.dayOfMonth} onChange={(e) => setDcaForm({ ...dcaForm, dayOfMonth: e.target.value })} className="input-base w-full">
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {dcaForm.envelopeId && dcaForm.amount && (
          <div className="mt-3 text-xs text-ink-faint">
            {dcaForm.frequency === 'monthly' ? `Le ${dcaForm.dayOfMonth || 1} de chaque mois` : 'Chaque semaine'}, <span className="font-semibold text-ink">{eur0(Number(dcaForm.amount) || 0)}</span> seront automatiquement déposés sur ce compte.
          </div>
        )}
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={() => setShowAddDca(false)} className="btn-ghost">Annuler</button>
          <button onClick={addDcaSchedule} className="btn-primary"><CalendarClock className="h-4 w-4" /> Planifier</button>
        </div>
      </Modal>

      {/* Envelope detail drill-down */}
      <Modal open={!!selectedEnvId} onClose={() => { setSelectedEnvId(null); setShowAddOrderInEnv(false); setIsRenamingEnv(false); }} title={selectedEnv ? `${selectedEnv.kind}` : 'Enveloppe'} maxWidth="max-w-6xl">
        {selectedEnv && (() => {
          const envPositions = positions.filter((p) => p.envelopeId === selectedEnv.id).slice().sort((a, b) => {
            const sa = a.sortOrder ?? null;
            const sb = b.sortOrder ?? null;
            if (sa !== null && sb !== null) return sa - sb;
            if (sa !== null) return -1;
            if (sb !== null) return 1;
            return b.value - a.value;
          });
          const envStocksValue = envPositions.reduce((s, p) => s + p.value, 0);
          const envOrders = state.brokerOrders.filter((o) => o.envelopeId === selectedEnv.id);
          const brokerProfile = selectedEnv.brokerId ? state.brokerFeeProfiles[selectedEnv.brokerId] : null;
          const totalVal = envStocksValue + selectedEnv.cash;
          const cashPct = totalVal > 0 ? (selectedEnv.cash / totalVal) * 100 : 0;
          const stocksPct = totalVal > 0 ? (envStocksValue / totalVal) * 100 : 0;
          const envPnl = envPositions.reduce((s, p) => s + p.pnl, 0);
          const envCost = envPositions.reduce((s, p) => s + p.cost, 0);
          const envPnlPct = envCost > 0 ? (envPnl / envCost) * 100 : 0;
          const saveEnvName = () => {
            const trimmed = envNameDraft.trim();
            if (trimmed && trimmed !== selectedEnv.name) {
              set((p) => ({
                ...p,
                brokerEnvelopes: p.brokerEnvelopes.map((en) =>
                  en.id === selectedEnv.id ? { ...en, name: trimmed } : en
                ),
              }));
            }
            setIsRenamingEnv(false);
          };
          return (
            <div className="space-y-3">
              {/* Editable envelope name */}
              <div className="flex items-center gap-2">
                {isRenamingEnv ? (
                  <>
                    <input
                      type="text"
                      value={envNameDraft}
                      onChange={(e) => setEnvNameDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveEnvName(); if (e.key === 'Escape') setIsRenamingEnv(false); }}
                      onBlur={saveEnvName}
                      autoFocus
                      className="input-base flex-1 text-base font-semibold"
                    />
                    <button onClick={saveEnvName} className="btn-primary text-xs px-3 py-1.5">OK</button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-bold text-ink flex-1 truncate">{selectedEnv.name}</h3>
                    <button
                      onClick={() => { setEnvNameDraft(selectedEnv.name); setIsRenamingEnv(true); }}
                      className="btn-ghost text-xs px-2.5 py-1.5 flex items-center gap-1.5"
                      title="Renommer l'enveloppe"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Renommer</span>
                    </button>
                  </>
                )}
              </div>

              {/* Compact stats row */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-lg border border-line-soft px-3 py-2 bg-bg-panel">
                  <div className="text-[11px] text-ink-faint">Cash</div>
                  <div className="num text-base font-bold text-accent-blue">{eur0(selectedEnv.cash)}</div>
                  <div className="text-[10px] text-ink-faint">{cashPct.toFixed(1)}%</div>
                </div>
                <div className="rounded-lg border border-line-soft px-3 py-2 bg-bg-panel">
                  <div className="text-[11px] text-ink-faint">Actions</div>
                  <div className="num text-base font-bold text-ink">{eur0(envStocksValue)}</div>
                  <div className="text-[10px] text-ink-faint">{stocksPct.toFixed(1)}%</div>
                </div>
                <div className="rounded-lg border border-line-soft px-3 py-2 bg-bg-panel">
                  <div className="text-[11px] text-ink-faint">Perf.</div>
                  <div className={`num text-base font-bold ${envPnl >= 0 ? 'text-brand' : 'text-accent-red'}`}>{envPnl >= 0 ? '+' : ''}{eur0(envPnl)}</div>
                  <div className={`text-[10px] ${envPnlPct >= 0 ? 'text-brand' : 'text-accent-red'}`}>{envPnlPct >= 0 ? '+' : ''}{envPnlPct.toFixed(1)}%</div>
                </div>
                <div className="rounded-lg border border-line-soft px-3 py-2 bg-bg-panel">
                  <div className="text-[11px] text-ink-faint">Total</div>
                  <div className="num text-base font-bold text-ink">{eur0(totalVal)}</div>
                  <div className="text-[10px] text-ink-faint">{envPositions.length} pos.</div>
                </div>
              </div>

              {/* New order + broker selector row */}
              <div className="flex items-center gap-2">
                <button onClick={() => { setOrderForm({ ...orderForm, envelopeId: selectedEnv.id, side: 'buy', ticker: '', name: '', isin: '', qty: '', price: '', fees: '', autoFees: true, autoTtf: true, ttf: '', sectors: [], regions: [], sectorInput: '', regionInput: '', isBoursoEtf: false, brokerId: '' }); setOrderError(null); setPriceFetch({ loading: false, status: null, ok: false }); setShowAddOrderInEnv(true); }} className="btn-primary shrink-0">
                  <Plus className="h-4 w-4" /> Nouvel ordre
                </button>
                <div className="flex items-center gap-2 rounded-lg bg-bg-hover px-3 py-2 text-xs text-ink-faint flex-1 min-w-0">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="shrink-0">Courtier:</span>
                  <select
                    value={selectedEnv.brokerId ?? ''}
                    onChange={(e) => {
                      const brokerId = e.target.value || undefined;
                      set((p) => ({
                        ...p,
                        brokerEnvelopes: p.brokerEnvelopes.map((en) =>
                          en.id === selectedEnv.id ? { ...en, brokerId } : en
                        ),
                      }));
                    }}
                    className="input-base flex-1 text-xs py-1 min-w-0"
                  >
                    {Object.values(state.brokerFeeProfiles).map((prof) => (
                      <option key={prof.id} value={prof.id}>{prof.name}</option>
                    ))}
                  </select>
                  {brokerProfile && (
                    <span className="shrink-0 whitespace-nowrap">TTF {brokerProfile.ttfRate}% · {eur0(brokerProfile.custodyFee)}/an</span>
                  )}
                </div>
              </div>

              {envPositions.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(() => {
                const sectorMap = new Map<string, number>();
                for (const p of envPositions) {
                  const cats = p.sectors.length > 0 ? p.sectors : ['Divers'];
                  for (const cat of cats) sectorMap.set(cat, (sectorMap.get(cat) ?? 0) + p.value);
                }
                const sectorData = Array.from(sectorMap.entries())
                  .map(([name, value]) => ({ name, value, color: SECTOR_PALETTE[0] }))
                  .sort((a, b) => b.value - a.value);
                sectorData.forEach((d, i) => { d.color = SECTOR_PALETTE[i % SECTOR_PALETTE.length]; });
                const sectorTotal = sectorData.reduce((s, d) => s + d.value, 0) || 1;
                return (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-faint mb-2">Répartition par catégorie</h4>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-full sm:w-1/2 h-[160px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={sectorData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                              innerRadius={35} outerRadius={65} paddingAngle={2} stroke={cc.pieStroke} strokeWidth={2}>
                              {sectorData.map((d, i) => (
                                <Cell key={i} fill={d.color} stroke={cc.pieStroke} strokeWidth={2} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{ background: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 12 }}
                              formatter={(v: number) => eur0(v)}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="w-full sm:w-1/2 space-y-1.5">
                        {sectorData.map((d) => (
                          <div key={d.name} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
                              <span className="text-ink-muted">{d.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="num text-ink font-medium">{eur0(d.value)}</span>
                              <span className="num text-ink-faint text-xs w-12 text-right">{((d.value / sectorTotal) * 100).toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const geoMap = new Map<string, number>();
                for (const p of envPositions) {
                  const regs = p.regions.length > 0 ? p.regions : ['Non spécifié'];
                  for (const r of regs) geoMap.set(r, (geoMap.get(r) ?? 0) + p.value);
                }
                const geoData = Array.from(geoMap.entries())
                  .map(([name, value]) => ({ name, value, color: GEO_PALETTE[0] }))
                  .sort((a, b) => b.value - a.value);
                geoData.forEach((d, i) => { d.color = GEO_PALETTE[i % GEO_PALETTE.length]; });
                const geoTotal = geoData.reduce((s, d) => s + d.value, 0) || 1;
                return (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-faint mb-2">Exposition géographique</h4>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-full sm:w-1/2 h-[160px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={geoData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                              innerRadius={35} outerRadius={65} paddingAngle={2} stroke={cc.pieStroke} strokeWidth={2}>
                              {geoData.map((d, i) => (
                                <Cell key={i} fill={d.color} stroke={cc.pieStroke} strokeWidth={2} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{ background: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 12 }}
                              formatter={(v: number) => eur0(v)}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="w-full sm:w-1/2 space-y-1.5">
                        {geoData.map((d) => (
                          <div key={d.name} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
                              <span className="text-ink-muted">{d.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="num text-ink font-medium">{eur0(d.value)}</span>
                              <span className="num text-ink-faint text-xs w-12 text-right">{((d.value / geoTotal) * 100).toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
                </div>
              )}

              {envPositions.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Positions</h4>
                    <button onClick={() => setShowTickers((s) => !s)} className="btn-ghost text-xs">
                      {showTickers ? 'Masquer Ticker/ISIN' : 'Afficher Ticker/ISIN'}
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="text-ink-faint border-b border-line-soft">
                          <th className="w-8 py-2.5 px-2"></th>
                          <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Valeur</th>
                          {showTickers && <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Ticker</th>}
                          {showTickers && <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">ISIN</th>}
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Qté</th>
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">PRU</th>
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Cours</th>
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Valeur</th>
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">±%</th>
                          <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2.5 px-3">Poids</th>
                          <th className="py-2.5 px-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {envPositions.map((r) => (
                          <tr
                            key={r.ticker}
                            draggable
                            onDragStart={(e) => { setDraggedTicker(r.ticker); e.dataTransfer.effectAllowed = 'move'; }}
                            onDragEnd={() => { setDraggedTicker(null); setDragOverTicker(null); }}
                            onDragOver={(e) => { e.preventDefault(); if (dragOverTicker !== r.ticker) setDragOverTicker(r.ticker); }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedTicker && draggedTicker !== r.ticker && selectedEnv) {
                                reorderPosition(selectedEnv.id, draggedTicker, r.ticker);
                              }
                              setDraggedTicker(null);
                              setDragOverTicker(null);
                            }}
                            className={`border-b border-line-soft hover:bg-bg-hover transition group ${draggedTicker === r.ticker ? 'opacity-40' : ''} ${dragOverTicker === r.ticker && draggedTicker && draggedTicker !== r.ticker ? 'bg-bg-hover ring-1 ring-inset ring-line-soft' : ''}`}
                          >
                            <td className="py-3 px-2 text-center cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-muted">
                              <GripVertical className="h-4 w-4 inline-block" />
                            </td>
                            <td className="py-3 px-3 font-medium text-ink whitespace-nowrap">{r.name}</td>
                            {showTickers && <td className="num py-3 px-3 text-ink-muted whitespace-nowrap">{r.ticker}</td>}
                            {showTickers && <td className="num py-3 px-3 text-ink-faint whitespace-nowrap text-xs font-mono">{r.isin || '—'}</td>}
                            <td className="num py-3 px-3 text-right text-ink whitespace-nowrap">{num(r.qty, 3)}</td>
                            <td className="num py-3 px-3 text-right text-ink-muted whitespace-nowrap">{eur(r.avgCost)}</td>
                            <td className="num py-3 px-3 text-right text-ink whitespace-nowrap">{eur(r.price)}</td>
                            <td className="num py-3 px-3 text-right font-semibold text-ink whitespace-nowrap">{eur(r.value)}</td>
                            <td className="num py-3 px-3 text-right whitespace-nowrap">
                              <Pill tone={r.pnlPct >= 0 ? 'pos' : 'neg'}>{pct(r.pnlPct)}</Pill>
                            </td>
                            <td className="num py-3 px-3 text-right text-ink-muted whitespace-nowrap">{((r.value / (envStocksValue || 1)) * 100).toFixed(1)}%</td>
                            <td className="py-3 px-2 text-right whitespace-nowrap">
                              <button onClick={() => openEditPosition(r)} className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-blue" title="Modifier la position">
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={() => setPositionToDelete(r)} className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red ml-1" title="Supprimer la position">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {envOrders.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Historique des transactions ({envOrders.length})</h4>
                    <button onClick={() => setShowEnvHistory((s) => !s)} className="btn-ghost text-xs">
                      {showEnvHistory ? 'Réduire' : 'Voir tout'}
                    </button>
                  </div>
                  {showEnvHistory && (
                    <div className="overflow-x-auto max-h-[240px] overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-bg-base">
                          <tr className="text-ink-faint border-b border-line-soft">
                            <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2">Date</th>
                            <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2">Type</th>
                            <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2">Titre</th>
                            <th className="text-left font-semibold uppercase text-[11px] tracking-wider py-2">ISIN</th>
                            <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2">Qté</th>
                            <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2">Prix</th>
                            <th className="text-right font-semibold uppercase text-[11px] tracking-wider py-2 pr-3">Montant</th>
                            <th className="py-2 pr-2"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {envOrders.slice().reverse().map((o) => {
                            const gross = o.qty * o.price;
                            const net = o.side === 'buy' ? gross + o.fees + (o.ttf || 0) : gross - o.fees;
                            const isCashFlow = o.ticker === 'DEPOT' || o.ticker === 'DCA';
                            const typeLabel = o.ticker === 'DEPOT' ? 'Apport' : o.ticker === 'DCA' ? 'Versement' : o.side === 'buy' ? 'Achat' : 'Vente';
                            return (
                              <tr key={o.id} className="border-b border-line-soft hover:bg-bg-hover transition group">
                                <td className="py-2 text-ink-muted whitespace-nowrap">{o.date}</td>
                                <td className="py-2">
                                  <span className={`chip ${isCashFlow ? 'bg-accent-blue/10 text-accent-blue border-accent-blue/30' : o.side === 'buy' ? 'bg-brand-glow text-brand border-brand/30' : 'bg-accent-red/10 text-accent-red border-accent-red/30'}`}>{typeLabel}</span>
                                </td>
                                <td className="py-2 font-medium text-ink">{o.name}</td>
                                <td className="num py-2 text-ink-faint whitespace-nowrap text-xs font-mono">{o.isin || '—'}</td>
                                <td className="num py-2 text-right text-ink">{num(o.qty, 3)}</td>
                                <td className="num py-2 text-right text-ink-muted">{eur(o.price)}</td>
                                <td className={`num py-2 text-right font-semibold whitespace-nowrap pr-3 ${o.side === 'buy' ? 'text-accent-red' : 'text-brand'}`}>{o.side === 'buy' ? '-' : '+'}{eur0(net)}</td>
                                <td className="py-2 pr-2 text-right whitespace-nowrap">
                                  <button onClick={() => openEditOrder(o)} className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-blue mr-1" title="Modifier le ticker">
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button onClick={() => setOrderToDelete(o)} className="opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {envPositions.length === 0 && envOrders.length === 0 && !showAddOrderInEnv && (
                <div className="py-8 text-center text-ink-faint text-sm">Aucune position ni transaction sur cette enveloppe.</div>
              )}
            </div>
          );
        })()}
      </Modal>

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
            <div className="block mb-3">
              <span className="label-cap block mb-1.5">Secteurs</span>
              <select
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && !editPosForm.sectors.includes(v)) setEditPosForm({ ...editPosForm, sectors: [...editPosForm.sectors, v] });
                  e.target.value = '';
                }}
                className="input-base w-full mb-2"
              >
                <option value="" disabled>Ajouter un secteur…</option>
                {PRESET_SECTORS.filter((s) => !editPosForm.sectors.includes(s)).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input type="text" value={editPosForm.sectorInput} onChange={(e) => setEditPosForm({ ...editPosForm, sectorInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const v = editPosForm.sectorInput.trim();
                    if (v && !editPosForm.sectors.includes(v)) setEditPosForm({ ...editPosForm, sectors: [...editPosForm.sectors, v], sectorInput: '' });
                  }
                }}
                placeholder="Secteur personnalisé…" className="input-base w-full mb-2" />
              {editPosForm.sectors.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {editPosForm.sectors.map((s) => (
                    <span key={s} className="inline-flex items-center gap-1 rounded-md bg-accent-blue/10 border border-accent-blue/30 px-2 py-0.5 text-xs text-accent-blue">
                      {s}
                      <button type="button" onClick={() => setEditPosForm({ ...editPosForm, sectors: editPosForm.sectors.filter((x) => x !== s) })} className="hover:text-accent-red transition">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="block mb-3">
              <span className="label-cap block mb-1.5">Régions</span>
              <select
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && !editPosForm.regions.includes(v)) setEditPosForm({ ...editPosForm, regions: [...editPosForm.regions, v] });
                  e.target.value = '';
                }}
                className="input-base w-full mb-2"
              >
                <option value="" disabled>Ajouter une région…</option>
                {PRESET_REGIONS.filter((r) => !editPosForm.regions.includes(r)).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input type="text" value={editPosForm.regionInput} onChange={(e) => setEditPosForm({ ...editPosForm, regionInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const v = editPosForm.regionInput.trim();
                    if (v && !editPosForm.regions.includes(v)) setEditPosForm({ ...editPosForm, regions: [...editPosForm.regions, v], regionInput: '' });
                  }
                }}
                placeholder="Région personnalisée…" className="input-base w-full mb-2" />
              {editPosForm.regions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {editPosForm.regions.map((r) => (
                    <span key={r} className="inline-flex items-center gap-1 rounded-md bg-brand-glow/10 border border-brand/30 px-2 py-0.5 text-xs text-brand">
                      {r}
                      <button type="button" onClick={() => setEditPosForm({ ...editPosForm, regions: editPosForm.regions.filter((x) => x !== r) })} className="hover:text-accent-red transition">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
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
          const netCost = posOrders.reduce((s, o) => {
            if (o.side === 'buy') return s + o.qty * o.price + o.fees + (o.ttf || 0);
            return s - o.qty * o.price - o.fees;
          }, 0);
          return (
            <div>
              <p className="text-sm text-ink-muted">
                Supprimer la position <span className="font-semibold text-ink">{positionToDelete.name}</span> ({positionToDelete.ticker}) ?
              </p>
              <p className="text-xs text-ink-faint mt-2">
                {posOrders.length} transaction{posOrders.length > 1 ? 's' : ''} sera supprimée{posOrders.length > 1 ? 's' : ''} et le cash de l'enveloppe {env?.name ?? ''} sera ajusté de <span className="font-medium text-ink">{eur0(Math.abs(netCost))}</span> ({netCost >= 0 ? 'débit' : 'crédit'}).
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
      <Modal open={!!orderToDelete} onClose={() => setOrderToDelete(null)} title="Supprimer l'ordre" maxWidth="max-w-md">
        {orderToDelete && (
          <div>
            <p className="text-sm text-ink-muted">
              Supprimer l'ordre <span className="font-semibold text-ink">{orderToDelete.side === 'buy' ? 'Achat' : 'Vente'}</span> de <span className="font-semibold text-ink">{orderToDelete.qty} {orderToDelete.ticker}</span> du {orderToDelete.date} ?
            </p>
            <p className="text-xs text-ink-faint mt-2">Le cash de l'enveloppe sera ajusté en conséquence.</p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setOrderToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={confirmDeleteOrder} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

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
      <Modal open={!!dcaToDelete} onClose={() => setDcaToDelete(null)} title="Supprimer le versement programmé" maxWidth="max-w-md">
        {dcaToDelete && (
          <div>
            <p className="text-sm text-ink-muted">
              Supprimer le versement programmé de <span className="font-semibold text-ink">{eur0(dcaToDelete.amount)}</span>
              {' '}({dcaToDelete.frequency === 'monthly' ? 'mensuel' : 'hebdomadaire'}) ?
            </p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setDcaToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => deleteDcaSchedule(dcaToDelete.id)} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Performance comparison chart */}
      <PerformanceChart snapshots={dbSnapshots} />

      {/* Full-screen New Order Modal */}
      {showAddOrderInEnv && selectedEnv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => { setShowAddOrderInEnv(false); setOrderError(null); }}>
          <div ref={orderModalRef} className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-line bg-bg-base shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-bg-base/95 px-5 py-3 backdrop-blur">
              <h3 className="text-base font-bold text-ink">Nouvel ordre — {selectedEnv.name}</h3>
              <button onClick={() => { setShowAddOrderInEnv(false); setOrderError(null); }} className="rounded-lg p-1.5 text-ink-faint hover:bg-bg-hover hover:text-ink transition">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1">Type</span>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setOrderForm({ ...orderForm, side: 'buy' })}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold border transition ${orderForm.side === 'buy' ? 'bg-brand-glow text-brand border-brand/30' : 'border-line text-ink-faint hover:text-ink'}`}>
                      Achat
                    </button>
                    <button type="button" onClick={() => setOrderForm({ ...orderForm, side: 'sell' })}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold border transition ${orderForm.side === 'sell' ? 'bg-accent-red/10 text-accent-red border-accent-red/30' : 'border-line text-ink-faint hover:text-ink'}`}>
                      Vente
                    </button>
                  </div>
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">Date</span>
                  <input type="date" value={orderForm.date} onChange={(e) => setOrderForm({ ...orderForm, date: e.target.value })} className="input-base w-full pr-8" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1">Ticker</span>
                  <input type="text" value={orderForm.ticker} onChange={(e) => setOrderForm({ ...orderForm, ticker: e.target.value })}
                    placeholder="EPA:AI" className="input-base w-full" />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">Nom</span>
                  <input type="text" value={orderForm.name} onChange={(e) => setOrderForm({ ...orderForm, name: e.target.value })}
                    placeholder="Air Liquide" className="input-base w-full" />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">Code ISIN</span>
                  <input type="text" value={orderForm.isin} onChange={(e) => setOrderForm({ ...orderForm, isin: e.target.value.toUpperCase() })}
                    placeholder="FR0000120074" maxLength={12} className="input-base w-full" />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={lookupPrice} disabled={priceFetch.loading}
                  className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border border-accent-blue/30 bg-accent-blue/10 text-accent-blue hover:bg-accent-blue/20 transition flex items-center gap-1.5 disabled:opacity-60">
                  {priceFetch.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  Rechercher le cours
                </button>
                {priceFetch.status && (
                  <div className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${priceFetch.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'}`}>
                    {priceFetch.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
                    <span>{priceFetch.status}</span>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="block">
                  <span className="label-cap block mb-1">Secteurs</span>
                  <div className="flex gap-1.5 mb-1">
                    <select
                      value=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v && !orderForm.sectors.includes(v)) setOrderForm({ ...orderForm, sectors: [...orderForm.sectors, v] });
                        e.target.value = '';
                      }}
                      className="input-base flex-1 text-xs py-1"
                    >
                      <option value="" disabled>Ajouter…</option>
                      {PRESET_SECTORS.filter((s) => !orderForm.sectors.includes(s)).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <input type="text" value={orderForm.sectorInput} onChange={(e) => setOrderForm({ ...orderForm, sectorInput: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const v = orderForm.sectorInput.trim();
                          if (v && !orderForm.sectors.includes(v)) setOrderForm({ ...orderForm, sectors: [...orderForm.sectors, v], sectorInput: '' });
                        }
                      }}
                      placeholder="Perso…" className="input-base flex-1 text-xs py-1" />
                  </div>
                  {orderForm.sectors.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {orderForm.sectors.map((s) => (
                        <span key={s} className="inline-flex items-center gap-0.5 rounded-md bg-accent-blue/10 border border-accent-blue/30 px-1.5 py-0.5 text-xs text-accent-blue">
                          {s}
                          <button type="button" onClick={() => setOrderForm({ ...orderForm, sectors: orderForm.sectors.filter((x) => x !== s) })} className="hover:text-accent-red transition">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="block">
                  <span className="label-cap block mb-1">Régions</span>
                  <div className="flex gap-1.5 mb-1">
                    <select
                      value=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v && !orderForm.regions.includes(v)) setOrderForm({ ...orderForm, regions: [...orderForm.regions, v] });
                        e.target.value = '';
                      }}
                      className="input-base flex-1 text-xs py-1"
                    >
                      <option value="" disabled>Ajouter…</option>
                      {PRESET_REGIONS.filter((r) => !orderForm.regions.includes(r)).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <input type="text" value={orderForm.regionInput} onChange={(e) => setOrderForm({ ...orderForm, regionInput: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const v = orderForm.regionInput.trim();
                          if (v && !orderForm.regions.includes(v)) setOrderForm({ ...orderForm, regions: [...orderForm.regions, v], regionInput: '' });
                        }
                      }}
                      placeholder="Perso…" className="input-base flex-1 text-xs py-1" />
                  </div>
                  {orderForm.regions.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {orderForm.regions.map((r) => (
                        <span key={r} className="inline-flex items-center gap-0.5 rounded-md bg-brand-glow/10 border border-brand/30 px-1.5 py-0.5 text-xs text-brand">
                          {r}
                          <button type="button" onClick={() => setOrderForm({ ...orderForm, regions: orderForm.regions.filter((x) => x !== r) })} className="hover:text-accent-red transition">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1">Quantité</span>
                  <input type="number" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })}
                    placeholder="0" className="input-base w-full" />
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">Prix unitaire</span>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-sm pointer-events-none">€</span>
                    <input type="number" step="0.01" value={orderForm.price} onChange={(e) => setOrderForm({ ...orderForm, price: e.target.value })}
                      placeholder="0.00" className="input-base w-full pl-7" />
                  </div>
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">Courtier</span>
                  <select
                    value={orderForm.brokerId || selectedEnv.brokerId || ''}
                    onChange={(e) => setOrderForm({ ...orderForm, brokerId: e.target.value })}
                    className="input-base w-full"
                  >
                    {Object.values(state.brokerFeeProfiles).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="label-cap block mb-1">Frais de courtage</span>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-sm pointer-events-none">€</span>
                      <input type="number" step="0.01" value={orderForm.autoFees ? computeAutoFees(Number(orderForm.qty) || 0, Number(orderForm.price) || 0, orderForm.brokerId || selectedEnv.brokerId, orderForm.isBoursoEtf).toFixed(2) : orderForm.fees} onChange={(e) => setOrderForm({ ...orderForm, fees: e.target.value })} disabled={orderForm.autoFees} placeholder="0.00" className="input-base w-full pl-7 disabled:opacity-60" />
                    </div>
                    <button type="button" onClick={() => setOrderForm({ ...orderForm, autoFees: !orderForm.autoFees })} className={`shrink-0 px-2.5 py-2 rounded-lg text-xs font-medium border transition ${orderForm.autoFees ? 'bg-accent-blue/10 text-accent-blue border-accent-blue/30' : 'bg-bg-panel text-ink-muted border-line-soft hover:bg-bg-hover'}`}>Auto</button>
                  </div>
                </label>
                <label className="block">
                  <span className="label-cap block mb-1">TTF</span>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-sm pointer-events-none">€</span>
                      <input type="number" step="0.01" value={orderForm.autoTtf ? computeAutoTtf(Number(orderForm.qty) || 0, Number(orderForm.price) || 0, orderForm.brokerId || selectedEnv.brokerId, orderForm.side, orderForm.isBoursoEtf).toFixed(2) : orderForm.ttf} onChange={(e) => setOrderForm({ ...orderForm, ttf: e.target.value })} disabled={orderForm.autoTtf} placeholder="0.00" className="input-base w-full pl-7 disabled:opacity-60" />
                    </div>
                    <button type="button" onClick={() => setOrderForm({ ...orderForm, autoTtf: !orderForm.autoTtf })} className={`shrink-0 px-2.5 py-2 rounded-lg text-xs font-medium border transition ${orderForm.autoTtf ? 'bg-accent-blue/10 text-accent-blue border-accent-blue/30' : 'bg-bg-panel text-ink-muted border-line-soft hover:bg-bg-hover'}`}>Auto</button>
                  </div>
                </label>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm text-ink-muted cursor-pointer select-none pb-2">
                    <input
                      type="checkbox"
                      checked={orderForm.isBoursoEtf}
                      onChange={(e) => setOrderForm({ ...orderForm, isBoursoEtf: e.target.checked })}
                      className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
                    />
                    ETF BoursoBank
                  </label>
                </div>
              </div>
              {orderForm.qty && orderForm.price && (
                <div className="rounded-lg border border-line-soft bg-bg-panel px-3 py-2 text-xs text-ink-faint">
                  {orderForm.side === 'buy' ? (
                    <div>Coût total: <span className="font-semibold text-ink">{eur0(Number(orderForm.qty) * Number(orderForm.price) + (orderForm.autoFees ? computeAutoFees(Number(orderForm.qty) || 0, Number(orderForm.price) || 0, orderForm.brokerId || selectedEnv.brokerId, orderForm.isBoursoEtf) : (Number(orderForm.fees) || 0)) + (orderForm.autoTtf ? computeAutoTtf(Number(orderForm.qty) || 0, Number(orderForm.price) || 0, orderForm.brokerId || selectedEnv.brokerId, orderForm.side, orderForm.isBoursoEtf) : (Number(orderForm.ttf) || 0)))}</span> déduit du cash</div>
                  ) : (
                    (() => {
                      const taxCfg = state.brokerTaxConfig[selectedEnv.kind];
                      const gross = Number(orderForm.qty) * Number(orderForm.price);
                      const fees = orderForm.autoFees ? computeAutoFees(Number(orderForm.qty) || 0, Number(orderForm.price) || 0, orderForm.brokerId || selectedEnv.brokerId, orderForm.isBoursoEtf) : (Number(orderForm.fees) || 0);
                      const net = gross - fees;
                      const tax = taxCfg ? (net * taxCfg.flatTax) / 100 + (net * taxCfg.socialContrib) / 100 : 0;
                      return (
                        <>
                          <div>Produit de vente: <span className="font-semibold text-ink">{eur0(net)}</span> ajouté au cash</div>
                          {taxCfg && (
                            <div className="text-ink-faint">
                              Dont impôt estimé: <span className="font-semibold text-accent-red">{eur0(tax)}</span>
                              <span className="text-ink-faint"> ({taxCfg.flatTax.toFixed(1)}% + {taxCfg.socialContrib.toFixed(1)}% = {(taxCfg.flatTax + taxCfg.socialContrib).toFixed(1)}%)</span>
                            </div>
                          )}
                        </>
                      );
                    })()
                  )}
                </div>
              )}
              {orderError && (
                <div className="rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{orderError}</div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button onClick={() => { setShowAddOrderInEnv(false); setOrderError(null); }} className="btn-ghost">Annuler</button>
                <button onClick={() => { setOrderForm({ ...orderForm, envelopeId: selectedEnv.id }); submitOrder(); }} className="btn-primary"><Plus className="h-4 w-4" /> Enregistrer l'ordre</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCashPrompt && (
        <Modal open onClose={() => { setShowCashPrompt(null); setCashPromptAmount(''); }} title={showCashPrompt.mode === 'deposit' ? 'Déposer sur cette enveloppe' : 'Retirer de cette enveloppe'} maxWidth="max-w-sm">
          <div className="space-y-4">
            <div>
              <label className="label-cap mb-1.5 block">Montant (€)</label>
              <input
                type="number"
                step="100"
                autoFocus
                value={cashPromptAmount}
                onChange={(e) => setCashPromptAmount(e.target.value)}
                placeholder="0"
                className="input-base w-full"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const amt = Number(cashPromptAmount);
                    if (amt > 0) {
                      quickCashAdjust(showCashPrompt.envelopeId, showCashPrompt.mode === 'deposit' ? amt : -amt);
                      setShowCashPrompt(null);
                      setCashPromptAmount('');
                    }
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowCashPrompt(null); setCashPromptAmount(''); }} className="btn-ghost">Annuler</button>
              <button
                onClick={() => {
                  const amt = Number(cashPromptAmount);
                  if (amt > 0) {
                    quickCashAdjust(showCashPrompt.envelopeId, showCashPrompt.mode === 'deposit' ? amt : -amt);
                    setShowCashPrompt(null);
                    setCashPromptAmount('');
                  }
                }}
                className={showCashPrompt.mode === 'deposit' ? 'btn-primary' : 'btn-ghost'}
              >
                {showCashPrompt.mode === 'deposit'
                  ? <><ArrowDownToLine className="h-4 w-4" /> Déposer</>
                  : <><ArrowUpFromLine className="h-4 w-4" /> Retirer</>}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}


