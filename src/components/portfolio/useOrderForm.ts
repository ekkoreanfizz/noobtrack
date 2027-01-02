import { useEffect, useState } from 'react';
import type { AppState, BrokerEnvelope, BrokerOrder, Holding, OrderSide } from '@/types';
import type { ExposureDraft } from '@/components/ExposureEditor';
import { TTF_RATE, isTtfSubject } from '@/data/ttf2026';
import { brokerFee, freeEtfPurchase, hasFreeEtf } from '@/fees';
import { contractTradeFee, isContractKind } from '@/contracts';
import { countryFromIsin, draftToHolding, isFund } from '@/exposure';
import { offerUndo } from '@/undo';
import { envFxRate, usdFmt, useFx } from '@/fx';
import { eur, eur0, fr, isoLocal, qty as qtyFmt, uid } from '@/format';
import { fetchNativeBatch, fetchPriceByTicker, type PriceQuote } from '@/services/priceService';
import { SCPI_EXPOSURE } from '@/scpi';
import { officialPrice, useScpiPrices } from '@/scpiPrices';
import { orderCashDelta, type ComputedPosition } from '@/positions';

interface OrderCtx {
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  selectedEnv: BrokerEnvelope | null;
  positions: ComputedPosition[];
  setPriceFetch: (v: { loading: boolean; status: string | null; ok: boolean }) => void;
  setShowAddOrderInEnv: (v: boolean) => void;
  /** Called with the sale just noted. */
  onSold: (id: string) => void;
}
/** « (126,70 pence) »: the price as the exchange shows it, when it is not in euros. */
export function nativeText(q: Pick<PriceQuote, 'nativePrice' | 'nativeCurrency'>): string {
  if (!q.nativePrice || !q.nativeCurrency || q.nativeCurrency === 'EUR') return '';
  const n = q.nativePrice;
  return ` (${q.nativeCurrency === 'USD' ? usdFmt(n) : q.nativeCurrency === 'GBp' ? `${fr(n, 2)} pence` : `${fr(n, 2)} ${q.nativeCurrency}`} à la Bourse)`;
}
/**
 * The "Nouvel ordre" panel's state and logic: the form, the fees and TTF worked out from the broker,
 * the price looked up from the ticker, the line's sector and country, and saving the order.
 */
export function useOrderForm({ state, set, selectedEnv, positions, setPriceFetch, setShowAddOrderInEnv, onSold }: OrderCtx) {
  // ── Order form state ──
  const [orderDraft, setOrderDraft] = useState<ExposureDraft>({ type: 'Action', sector: '', country: '' });
  const [editExposure, setEditExposure] = useState(false);
  const scpiPrices = useScpiPrices();
  const [orderForm, setOrderForm] = useState({
    side: 'buy' as OrderSide,
    date: isoLocal(),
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
    /** « ETF sans frais de courtage »: null = known from the name, the date and the amount. */
    etfFree: null as boolean | null,
    brokerId: '' as string,
    /** "Ligne déjà détenue": quantity and PRU from the bank, no fees, no cash moved. */
    initial: false,
    /** Currency in which the price is typed (dollars: lines quoted in the US, never on a PEA). */
    currency: 'EUR' as 'EUR' | 'USD',
    /** Dollars for 1 euro, typed by hand; empty = the ECB rate. */
    fxRate: '',
    /** SCPI: value of one unit today (no quote on the exchange), empty = the price paid. */
    unitNow: '',
  });
  // The dollar rate is fetched only when a dollar line exists or the order panel is open on a non-PEA account.
  const fx = useFx(state.brokerEnvelopes.some((e) => e.currency === 'USD') || state.holdings.some((h) => h.currency === 'USD'));

  // Fees from the account's broker profile (PEA: legal cap of 0.5 % for online orders).
  // Assurance vie / PER: the contract's % on ETF and share trades, nothing on funds.
  const computeAutoFees = (qty: number, price: number, brokerId?: string, etfFree = false, envKind?: BrokerEnvelope['kind'], env?: BrokerEnvelope, type?: Holding['type']) =>
    env && isContractKind(env.kind) && env.contract
      ? contractTradeFee(env, qty * price, type)
      : brokerFee(brokerId ? state.brokerFeeProfiles[brokerId] : null, qty * price, { etf: etfFree, envKind });

  /** The purchase is an ETF at a broker that has free ones: `on` = counted without brokerage. Null for any other order. */
  const etfOffer = (qty: number, price: number, env: BrokerEnvelope | null | undefined, brokerId?: string) => {
    const p = brokerId ? state.brokerFeeProfiles[brokerId] : null, t = orderForm.ticker.trim().toUpperCase();
    const type = state.holdings.find((h) => h.ticker === t && h.envelopeId === env?.id)?.type ?? orderDraft.type;
    if (!env || env.contract || orderForm.side !== 'buy' || orderForm.initial || !t || type === 'SCPI' || !isFund({ type }) || !hasFreeEtf(p)) return null;
    return { on: orderForm.etfFree ?? freeEtfPurchase(p, { etf: true, name: orderForm.name, date: orderForm.date, amount: qty * price }) };
  };

  // TTF: only purchases of the French companies on the year's official list (> 1 Md€),
  // never ETFs, foreign shares or sales. The ISIN decides; without it, no TTF.
  const computeAutoTtf = (qty: number, price: number, brokerId?: string, side: OrderSide = 'buy', isin?: string) => {
    if (side === 'sell') return 0;
    if (!isTtfSubject(isin)) return 0;
    const profile = brokerId ? state.brokerFeeProfiles[brokerId] : null;
    const rate = profile?.ttfRate ?? TTF_RATE;
    return qty * price * rate / 100;
  };

  // An ISIN typed by hand gives the country of a share.
  useEffect(() => {
    const c = countryFromIsin(orderForm.isin.trim().toUpperCase());
    if (c) setOrderDraft((d) => (d.type === 'Action' && !d.country ? { ...d, country: c } : d));
  }, [orderForm.isin]);

  const [orderError, setOrderError] = useState<string | null>(null);
  const orderEnv = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId) ?? selectedEnv;
  // The account decides the currency: in a dollar account, prices, fees and cash are in dollars.
  const orderUsd = orderEnv?.currency === 'USD';
  const orderFx = Number(String(orderForm.fxRate).replace(',', '.')) || (orderEnv ? envFxRate(orderEnv) : 0) || fx?.usd || 0;
  /** Price typed in the panel, in euros (dollars converted at the order's rate). */
  const toEur = (typed: number) => (orderUsd ? (orderFx > 0 ? typed / orderFx : 0) : typed);



  // Auto-fetch price based solely on the ticker. The ISIN is metadata only
  // and never triggers a price lookup.
  useEffect(() => {
    const ticker = orderForm.ticker.trim().toUpperCase();
    if (!ticker) return;
    // An SCPI is not quoted: its price is typed.
    if (orderDraft.type === 'SCPI') { setPriceFetch({ loading: false, status: null, ok: true }); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        // A line already held in dollars keeps its dollar listing.
        const heldUsd = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId)?.currency === 'USD';
        if (heldUsd) {
          const n = (await fetchNativeBatch([ticker])).get(ticker);
          if (cancelled) return;
          if (!n || n.currency !== 'USD') {
            // Not quoted in dollars as typed: fall back to the euro lookup, converted.
            const q = await fetchPriceByTicker(ticker);
            const env = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId);
            const rate = env ? envFxRate(env) : 0;
            if (cancelled || !q?.price || !(rate > 0)) return;
            setOrderForm((f) => (f.ticker.trim().toUpperCase() === ticker ? { ...f, price: f.initial ? f.price : String(+(q.price! * rate).toFixed(2)), name: q.name || f.name } : f));
            setPriceFetch({ loading: false, status: `Cours du jour\u00a0: ${eur(q.price)} soit ${usdFmt(q.price * rate)}`, ok: true });
            return;
          }
          setOrderForm((f) => (f.ticker.trim().toUpperCase() === ticker ? { ...f, price: f.initial ? f.price : String(n.price) } : f));
          setPriceFetch({ loading: false, status: `Cours du jour\u00a0: ${usdFmt(n.price)}`, ok: true });
          return;
        }
        const q = await fetchPriceByTicker(ticker);
        if (cancelled) return;
        if (q) {
          const inUsd = q.nativeCurrency === 'USD' && typeof q.nativePrice === 'number' && q.nativePrice > 0;
          const env = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId);
          const usdAccount = env?.currency === 'USD';
          const rate = env ? envFxRate(env) : 0;
          // Dollar account: the dollar price (or the euro price converted); euro account: the euro price.
          const typed = usdAccount ? (inUsd ? (q.nativePrice as number) : rate > 0 && q.price ? +(q.price * rate).toFixed(2) : null) : q.price;
          setOrderForm((f) => (f.ticker.trim().toUpperCase() !== ticker ? f
            : { ...f, price: typed != null && !f.initial ? String(typed) : f.price, name: q.name || f.name, isin: f.isin.trim() || q.isin || '' }));
          const shown = inUsd && usdAccount ? usdFmt(q.nativePrice as number) : `${eur(q.price ?? 0)}${nativeText(q)}`;
          setPriceFetch({ loading: false, status: `Cours du jour\u00a0: ${shown}${q.name ? ' · ' + q.name : ''}`, ok: true });
        }
      } catch {
        // silent — user can still search manually
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(t); };
    // Only a new ticker triggers a lookup; account and lines are read as they are then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderForm.ticker]);

  /** A French share may owe the 0,4 % purchase tax, and only its ISIN says so: without it the tax stays at 0. */
  const taxUnknown = () => orderForm.side === 'buy' && !orderForm.initial && orderForm.autoTtf && !orderForm.isin.trim() && !!orderForm.ticker.trim() && !orderUsd
    && orderDraft.type === 'Action' && !state.holdings.some((h) => h.ticker === orderForm.ticker.trim().toUpperCase() && isFund(h)) && !/\.(?!PA$)[A-Z]+$/i.test(orderForm.ticker.trim());

  const submitOrder = async () => {
    const qty = Number(orderForm.qty);
    const typedPrice = Number(orderForm.price);
    const price = toEur(typedPrice);
    if (orderUsd && !(orderFx > 0)) { setOrderError('Indique le taux de change (dollars pour 1 €).'); return; }
    const env = state.brokerEnvelopes.find((e) => e.id === orderForm.envelopeId);
    const orderBrokerId = orderForm.brokerId || env?.brokerId;
    // Typed fees are in the account's currency; orders keep them in euros.
    const k = orderUsd ? orderFx : 1;
    const initial = orderForm.initial && orderForm.side === 'buy';
    const fees = initial ? 0 : orderForm.autoFees ? computeAutoFees(qty, price, orderBrokerId, !!etfOffer(qty, price, env, orderBrokerId)?.on, env?.kind, env, state.holdings.find((h) => h.ticker === orderForm.ticker.trim().toUpperCase() && h.envelopeId === env?.id)?.type ?? orderDraft.type) : (Number(orderForm.fees) || 0) / k;
    const ttf = initial ? 0 : orderForm.autoTtf ? computeAutoTtf(qty, price, orderBrokerId, orderForm.side, orderForm.isin) : (Number(orderForm.ttf) || 0) / k;

    if (!orderForm.ticker.trim() && !orderForm.isin.trim()) { setOrderError('Veuillez saisir un ticker ou un code ISIN.'); return; }
    if (!qty || qty <= 0) { setOrderError('Veuillez saisir une quantité valide.'); return; }
    if (!price || price <= 0) { setOrderError('Veuillez saisir un prix valide.'); return; }
    if (!orderForm.envelopeId) { setOrderError('Veuillez sélectionner une enveloppe.'); return; }
    if (orderForm.side === 'sell') {
      const heldQty = positions.find((p) => p.envelopeId === orderForm.envelopeId && p.ticker === (orderForm.ticker.trim() || orderForm.isin.trim()).toUpperCase())?.qty ?? 0;
      if (qty > heldQty + 1e-9) { setOrderError(heldQty > 0 ? `Tu ne détiens que ${qtyFmt(heldQty)} titre${heldQty > 1 ? 's' : ''} de cette ligne.` : 'Cette ligne n’est pas détenue dans ce compte.'); return; }
    }
    if (!env) { setOrderError('Enveloppe introuvable.'); return; }

    const money = env.currency === 'USD' ? (v: number) => usdFmt(v, 0) : eur0;
    const need = orderUsd ? qty * typedPrice + (fees + ttf) * orderFx : qty * price + fees + ttf;
    if (!initial && orderForm.side === 'buy' && need > env.cash + 1e-9) {
      setOrderError(`Liquidités insuffisantes sur ${env.name} : ${money(env.cash)} disponibles, ${money(need)} nécessaires.`);
      return;
    }
    setOrderError(null);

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
      ...(orderUsd ? { currency: 'USD' as const, priceCcy: typedPrice, fxRate: orderFx } : {}),
      ...(initial ? { initial: true } : {}),
    };
    const cashMove = orderCashDelta(order);
    const usdFields = orderUsd ? { currency: 'USD' as const, priceCcy: typedPrice } : {};
    // A line in dollars is valued at today's ECB rate (the order keeps its own rate).
    const scpi = orderDraft.type === 'SCPI', typedNow = Number(orderForm.unitNow) || 0;
    const draft = scpi && !orderDraft.exposure ? { ...orderDraft, exposure: SCPI_EXPOSURE } : orderDraft;
    const official = scpi ? officialPrice(order, scpiPrices) : undefined;
    /* Typed, and not the official price: the official one will not replace it. */
    const own = (h?: Holding) => (typedNow ? typedNow !== official?.price : !!h?.ownUnit) || undefined;
    const unitNow = (h?: Holding) => typedNow || h?.manualPrice || h?.price || price;
    const priceNow = scpi ? unitNow() : orderUsd && fx?.usd ? typedPrice / fx.usd : price;

    set((p) => {
      const newEnvelopes = p.brokerEnvelopes.map((e) => {
        if (e.id !== orderForm.envelopeId) return e;
        return { ...e, cash: e.cash + cashMove };
      });

      // Also update or create a holding for live price tracking
      const ticker = order.ticker;
      const existingHoldingIdx = p.holdings.findIndex((h) => h.ticker === ticker && h.envelopeId === orderForm.envelopeId);
      const newHoldings = [...p.holdings];
      if (existingHoldingIdx >= 0) {
        const existing = newHoldings[existingHoldingIdx];
        newHoldings[existingHoldingIdx] = { ...existing, price: scpi ? unitNow(existing) : priceNow, ...(scpi ? { manualPrice: unitNow(existing), ownUnit: own(existing) } : {}), ...usdFields, isin: order.isin || existing.isin };
      } else {
        const envCount = newHoldings.filter((h) => h.envelopeId === orderForm.envelopeId).length;
        newHoldings.push({
          id: uid(),
          name: order.name,
          ticker,
          isin: order.isin,
          sectors: [],
          regions: [],
          ...draftToHolding(draft),
          ...(scpi ? { manualPrice: priceNow, ownUnit: own() } : {}),
          qty: orderForm.side === 'buy' ? qty : 0,
          pru: price,
          price: priceNow,
          ...usdFields,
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

    const unknownTax = taxUnknown();
    offerUndo(`${initial ? 'Ligne ajoutée' : order.side === 'buy' ? 'Achat noté' : 'Vente notée'} : ${qtyFmt(qty)} ${order.name}${unknownTax ? '. Taxe d’achat pas calculée, vérifie ton avis d’opéré' : ''}`, state);

    setOrderDraft({ type: 'Action', sector: '', country: '' });
    setOrderForm({
      side: 'buy',
      date: isoLocal(),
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
      etfFree: null,
      brokerId: '',
      initial: false,
      currency: 'EUR',
      fxRate: '',
      unitNow: '',
    });
    setShowAddOrderInEnv(false);
    if (order.side === 'sell') onSold(order.id);

    if (scpi) return;
    // Auto-fetch live price based on the ticker only (ISIN is metadata)
    try {
      if (order.currency === 'USD') {
        const n = (await fetchNativeBatch([order.ticker])).get(order.ticker);
        if (n && n.currency === 'USD') {
          set((p) => ({
            ...p,
            holdings: p.holdings.map((h) => (h.ticker === order.ticker && h.envelopeId === order.envelopeId
              ? { ...h, priceCcy: n.price, price: fx?.usd ? n.price / fx.usd : h.price }
              : h)),
          }));
        }
        return;
      }
      const q = await fetchPriceByTicker(order.ticker);
      if (q) {
        set((p) => ({
          ...p,
          holdings: p.holdings.map((h) =>
            h.ticker === order.ticker && h.envelopeId === orderForm.envelopeId
              ? { ...h, price: q.price ?? h.price, name: q.name || h.name, isin: h.isin || q.isin || undefined }
              : h,
          ),
        }));
      }
    } catch {
      // silent
    }
  };

  return { scpiPrices, orderDraft, setOrderDraft, editExposure, setEditExposure, orderForm, setOrderForm, orderError, setOrderError, fx, computeAutoFees, computeAutoTtf, etfOffer, orderEnv, orderUsd, orderFx, toEur, submitOrder, taxUnknown };
}
