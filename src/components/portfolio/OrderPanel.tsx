import { isOpen } from '@/closeAccount';
import type { AppState, BrokerEnvelope } from '@/types';
import type { ComputedPosition } from '@/positions';
import { Modal, DecimalInput } from '@/components/ui';
import ContractImport from '@/components/ContractImport';
import { DividendForm, type DividendTarget } from '@/components/Dividends';
import ExposureEditor from '@/components/ExposureEditor';
import TickerSearch from '@/components/TickerSearch';
import { TTF_RATE, TTF_YEAR, isTtfSubject } from '@/data/ttf2026';
import { SCPI_EXPOSURE } from '@/scpi';
import { officialPrice } from '@/scpiPrices';
import { OfficialNote } from '@/components/portfolio/OfficialNote';
import { contractPreset } from '@/contracts';
import { countryFromIsin, countryFromTicker, draftOf, isFund, presetById, presetFor, sectorFromYahoo } from '@/exposure';
import { FREE_ETF } from '@/fees';
import { envFxRate, fxDateFr, usdFmt } from '@/fx';
import { eur, eur0, fr, plural, qty } from '@/format';
import { taxedAtSale } from '@/envelopeTax';
import type { useOrderForm } from '@/components/portfolio/useOrderForm';

type Setter<T> = (v: T) => void;
export interface PanelProps {
  /** True when the panel was not opened from an account. */
  askAccount: boolean;
  order: ReturnType<typeof useOrderForm>;
  state: AppState; set: (fn: (p: AppState) => AppState) => void;
  positions: ComputedPosition[]; scopePositions: ComputedPosition[];
  envOf: (id: string) => BrokerEnvelope | undefined;
  showAddOrderInEnv: boolean; setShowAddOrderInEnv: Setter<boolean>;
  priceFetch: { loading: boolean; status: string | null; ok: boolean };
  showManualTicker: boolean; setShowManualTicker: Setter<boolean>;
  dividendFor: DividendTarget | null; setDividendFor: Setter<DividendTarget | null>;
  contractImport: string | null; setContractImport: Setter<string | null>;
}
/** The "Nouvel ordre" side panel (and the windows it opens): a buy or a sale. */
export default function OrderPanel(props: PanelProps) {
  const { askAccount, order, state, set, positions, scopePositions, envOf, showAddOrderInEnv, setShowAddOrderInEnv, priceFetch, showManualTicker, setShowManualTicker,
    dividendFor, setDividendFor, contractImport, setContractImport } = props;
  const { orderDraft, setOrderDraft, editExposure, setEditExposure, orderForm, setOrderForm, orderError, setOrderError, fx, computeAutoFees, computeAutoTtf, etfOffer, orderEnv, orderUsd, orderFx, toEur, submitOrder, taxUnknown, scpiPrices } = order;
  return (
    <>
      {/* Panneau « Nouvel ordre » (à droite) */}
      {showAddOrderInEnv && orderEnv && (() => {
        const q = Number(orderForm.qty) || 0;
        const typed = Number(orderForm.price) || 0;
        const price = toEur(typed);
        // k: dollars for 1 euro in a dollar account (fees are computed in euros, shown in the account's currency).
        const k = orderUsd ? orderFx : 1;
        const m = (vEur: number) => (orderUsd ? usdFmt(vEur * k) : eur(vEur));
        const brokerId = orderForm.brokerId || orderEnv.brokerId;
        const initial = orderForm.initial && orderForm.side === 'buy';
        const offer = etfOffer(q, price, orderEnv, brokerId);
        const fees = initial ? 0 : orderForm.autoFees ? computeAutoFees(q, price, brokerId, !!offer?.on, orderEnv.kind, orderEnv, state.holdings.find((h) => h.ticker === orderForm.ticker.trim().toUpperCase() && h.envelopeId === orderEnv.id)?.type ?? orderDraft.type) : (Number(orderForm.fees) || 0) / k;
        const ttf = !initial && orderForm.side === 'buy' ? (orderForm.autoTtf ? computeAutoTtf(q, price, brokerId, orderForm.side, orderForm.isin) : (Number(orderForm.ttf) || 0) / k) : 0;
        const gross = q * price;
        const total = orderForm.side === 'buy' ? gross + fees + ttf : gross - fees;
        const grossCcy = orderUsd ? q * typed : gross;
        const totalCcy = orderUsd ? (orderForm.side === 'buy' ? grossCcy + (fees + ttf) * k : grossCcy - fees * k) : total;
        const t = orderForm.ticker.trim().toUpperCase();
        const held = t ? positions.find((p) => p.envelopeId === orderEnv.id && p.ticker === t) : undefined;
        const existing = t ? state.holdings.find((h) => h.ticker === t && h.envelopeId === orderEnv.id) : undefined;
        const taxCfg = state.brokerTaxConfig[orderEnv.kind];
        const gain = orderForm.side === 'sell' && held ? total - held.avgCost * q : null;
        const rate = taxCfg ? taxCfg.flatTax + taxCfg.socialContrib : 0;
        const tax = gain !== null && gain > 0 && taxedAtSale(orderEnv) ? (gain * rate) / 100 : 0;
        const cashAfter = initial ? orderEnv.cash : orderEnv.cash + (orderForm.side === 'buy' ? -totalCcy : totalCcy);
        const profile = brokerId ? state.brokerFeeProfiles[brokerId] : undefined;
        const close = () => { setShowAddOrderInEnv(false); setOrderError(null); };
        return (
          <Modal side open label="Nouvel ordre" onClose={close} title={`${initial ? 'Ligne déjà détenue' : held ? (orderForm.side === 'buy' ? 'Acheter' : 'Vendre') : 'Nouvel ordre'}${askAccount ? '' : ` · ${orderEnv.name}`}`} maxWidth="max-w-[480px]">
              <div className="flex flex-col gap-4">
                <div role="radiogroup" aria-label="Type de saisie" className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1 text-sm">
                  {([false, true] as const).map((v) => (
                    <button key={String(v)} role="radio" aria-checked={orderForm.initial === v} onClick={() => setOrderForm({ ...orderForm, initial: v, ...(v ? { side: 'buy' as const } : {}) })}
                      className={`rounded-lg py-1.5 ${orderForm.initial === v ? 'bg-bg-hover font-medium text-ink' : 'text-ink-muted'}`}>{v ? 'Ligne déjà détenue' : 'Nouvel ordre'}</button>
                  ))}
                </div>
                {initial && <p className="-mt-1 text-[13px] text-ink-muted">Pour une ligne que tu avais avant d’utiliser l’appli : mets la quantité et le PRU affichés par ta banque. Aucun frais ni TTF n’est ajouté (ils sont déjà dans ce PRU) et les liquidités du compte ne bougent pas.</p>}
                {!initial && <div role="radiogroup" aria-label="Sens" className="grid grid-cols-2 gap-1 rounded-xl bg-bg-hover p-1 text-sm">
                  {(['buy', 'sell'] as const).map((s) => (
                    <button key={s} role="radio" aria-checked={orderForm.side === s} onClick={() => setOrderForm({ ...orderForm, side: s })}
                      className={`rounded-lg py-2 ${orderForm.side === s ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted'}`}>{s === 'buy' ? 'Achat' : 'Vente'}</button>
                  ))}
                </div>}

                <div className={`grid gap-3 ${askAccount ? 'grid-cols-[minmax(0,1fr)_150px]' : ''}`}>
                  {askAccount && <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Compte</span>
                    <select value={orderEnv.id} onChange={(e) => {
                      const next = state.brokerEnvelopes.find((x) => x.id === e.target.value);
                      // Moving between a euro and a dollar account: the typed price follows the account's currency.
                      const v = Number(orderForm.price);
                      const toUsd = next?.currency === 'USD' && !orderUsd;
                      const toEurAcc = next?.currency !== 'USD' && orderUsd;
                      const r = next?.currency === 'USD' ? envFxRate(next) : orderFx;
                      const conv = v > 0 && r > 0 && (toUsd || toEurAcc) ? String(+(toUsd ? v * r : v / r).toFixed(2)) : orderForm.price;
                      setOrderForm({ ...orderForm, envelopeId: e.target.value, price: conv, fxRate: '' });
                    }} className="input-base w-full">
                      {state.brokerEnvelopes.filter(isOpen).map((e) => <option key={e.id} value={e.id}>{e.name} · {e.currency === 'USD' ? usdFmt(e.cash, 0) : eur0(e.cash)} disponibles</option>)}
                    </select></label>}
                  <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Date</span>
                    <input type="date" value={orderForm.date} onChange={(e) => setOrderForm({ ...orderForm, date: e.target.value })} className="input-base w-full" /></label>
                </div>

                <div>
                  <span className="mb-2 block text-[12.5px] text-ink-muted">Titre</span>
                  {orderForm.ticker ? (
                    <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-bg-base px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{orderForm.name || orderForm.ticker}</div>
                        <div className="truncate text-xs text-ink-muted">{[orderForm.ticker, orderForm.isin].filter(Boolean).join(' · ')}</div>
                      </div>
                      <button onClick={() => setOrderForm({ ...orderForm, ticker: '', name: '', isin: '', price: '', currency: 'EUR', fxRate: '', unitNow: '' })} className="shrink-0 text-[13px] font-medium text-brand hover:underline">Changer</button>
                    </div>
                  ) : (
                    <TickerSearch
                      autoFocus scpi
                      held={state.holdings.filter((h) => h.envelopeId === orderEnv.id).map((h) => ({ ticker: h.ticker, name: h.name, isin: h.isin, type: h.type }))}
                      onPick={(s) => {
                        const h = state.holdings.find((x) => x.ticker === s.symbol && x.envelopeId === orderEnv.id);
                        setOrderForm((f) => ({ ...f, ticker: s.symbol, name: s.name, isin: s.isin ?? h?.isin ?? f.isin }));
                        if (!s.name) setShowManualTicker(true); // an SCPI added by its ISIN: its name is typed
                        if (h) setOrderDraft(draftOf(h));
                        else if (s.type === 'SCPI') { setOrderDraft({ type: 'SCPI', sector: '', country: '', exposure: SCPI_EXPOSURE }); setEditExposure(false); }
                        if (s.type === 'SCPI' || h?.type === 'SCPI') { const p = h?.ownUnit ? undefined : officialPrice({ name: s.name, ticker: s.symbol, isin: s.isin }, scpiPrices); setOrderForm((f) => ({ ...f, unitNow: p ? String(p.price) : '' })); }
                        else if (s.type) {
                          // A share gets its sector from Yahoo and its country from the ISIN, when known.
                          const type = s.type === 'Action' ? 'Action' : s.type === 'ETF' ? 'ETF' : 'Fonds';
                          setOrderDraft((d) => ({ ...d, type, ...(type === 'Action' ? { sector: sectorFromYahoo(s.sector) ?? '', country: countryFromIsin(s.isin) ?? countryFromTicker(s.symbol) ?? '' } : {}) }));
                          setEditExposure(false);
                        }
                      }}
                    />
                  )}
                  <button onClick={() => setShowManualTicker(!showManualTicker)} className="mt-2 text-[12.5px] text-ink-muted underline hover:text-ink">{showManualTicker ? 'Masquer la saisie manuelle' : 'Saisir le ticker, le nom ou l’ISIN à la main'}</button>
                  {showManualTicker && (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <input value={orderForm.ticker} onChange={(e) => setOrderForm({ ...orderForm, ticker: e.target.value.toUpperCase() })} placeholder="Ticker" aria-label="Ticker" className="input-base" />
                      <input value={orderForm.name} onChange={(e) => setOrderForm({ ...orderForm, name: e.target.value })} placeholder="Nom" aria-label="Nom" className="input-base" />
                      <input value={orderForm.isin} onChange={(e) => setOrderForm({ ...orderForm, isin: e.target.value.toUpperCase() })} placeholder="ISIN" aria-label="ISIN" maxLength={12} className="input-base" />
                    </div>
                  )}
                  {priceFetch.status && <p className={`mt-2 text-xs ${priceFetch.ok ? 'text-ink-muted' : 'text-accent-amber'}`}>{priceFetch.loading ? 'Recherche du cours…' : priceFetch.status}</p>}
                </div>

                {held && (
                  <div className="rounded-lg bg-bg-base px-4 py-3 text-[13px] text-ink-muted">
                    Déjà détenu : <strong className="text-ink">{plural(held.qty, 'titre')}</strong>, prix moyen {held.currency === 'USD' && held.avgCostCcy ? `${usdFmt(held.avgCostCcy)} (${eur(held.avgCost)})` : eur(held.avgCost)}. Ses infos (secteur, pays, composition) sont reprises.
                  </div>
                )}
                {!existing && orderForm.side === 'buy' && orderForm.ticker && (() => {
                  const fund = isFund({ type: orderDraft.type });
                  const preset = fund ? (presetById(orderDraft.exposure?.presetId) ?? (orderDraft.exposure ? undefined : presetFor({ isin: orderForm.isin, name: orderForm.name }))) : undefined;
                  const known = fund ? !!(orderDraft.exposure || preset) : !!(orderDraft.sector && orderDraft.country);
                  if (known && !editExposure) {
                    return (
                      <div className="flex items-start justify-between gap-3 rounded-lg bg-bg-base px-4 py-2 text-[13px]">
                        <span className="text-ink-muted">{fund
                          ? <>Composition : <strong className="font-medium text-ink">{preset ? `indice ${preset.label}` : orderDraft.exposure?.source ?? 'saisie'}</strong> (reconnue automatiquement)</>
                          : <>Secteur <strong className="font-medium text-ink">{orderDraft.sector}</strong> · pays <strong className="font-medium text-ink">{orderDraft.country}</strong> (trouvés automatiquement)</>}</span>
                        <button onClick={() => setEditExposure(true)} className="shrink-0 font-medium text-brand hover:underline">modifier</button>
                      </div>
                    );
                  }
                  return (
                    <div>
                      {!known && <p className="mb-2 text-[13px] text-ink-muted">{fund ? 'Composition non reconnue : choisis l’indice suivi (sinon elle comptera en « Non renseigné »).'
                        : orderDraft.sector ? 'Secteur trouvé automatiquement ; le pays n’a pas pu l’être (ISIN inconnu) : choisis-le.'
                          : orderDraft.country ? 'Pays trouvé d’après l’ISIN ; le secteur n’a pas pu l’être : choisis-le.'
                            : 'Secteur et pays introuvables automatiquement : choisis-les ici.'}</p>}
                      <ExposureEditor compact value={orderDraft} onChange={setOrderDraft} isin={orderForm.isin} name={orderForm.name} />
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-3">
                  <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Quantité{orderForm.side === 'sell' && held ? ` (max ${qty(held.qty)})` : ''}</span>
                    <DecimalInput inputMode="decimal" min="0" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })} placeholder="0" className="input-base w-full" /></label>
                  <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">{initial ? `PRU de ta banque (${orderUsd ? '$' : '€'})` : orderDraft.type === 'SCPI' ? 'Prix payé par part (€)' : `Cours d’exécution (${orderUsd ? '$' : '€'})`}</span>
                    <DecimalInput inputMode="decimal" step="0.01" min="0" value={orderForm.price} onChange={(e) => setOrderForm({ ...orderForm, price: e.target.value })} placeholder="0,00" className="input-base w-full" /></label>
                </div>

                {orderDraft.type === 'SCPI' && orderForm.ticker && orderForm.side === 'buy' && (
                  <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Valeur d’une part aujourd’hui (€)</span>
                    <DecimalInput inputMode="decimal" step="0.01" min="0" value={orderForm.unitNow} onChange={(e) => setOrderForm({ ...orderForm, unitNow: e.target.value })} placeholder={existing?.manualPrice ? fr(existing.manualPrice, 2) : 'comme le prix payé'} className="input-base w-full" />
                    <OfficialNote official={officialPrice(orderForm, scpiPrices)} value={Number(orderForm.unitNow) || 0} onTake={(v) => setOrderForm({ ...orderForm, unitNow: v })} /></label>
                )}

                {orderUsd && (
                  <label className="block"><span className="mb-2 block text-[12.5px] text-ink-muted">Taux appliqué : 1 € =</span>
                    <div className="relative">
                      <DecimalInput inputMode="decimal" step="0.0001" min="0" aria-label="Taux de change (dollars pour 1 euro)"
                        value={orderForm.fxRate || (fx ? String(fx.usd) : '')} onChange={(e) => setOrderForm({ ...orderForm, fxRate: e.target.value })}
                        placeholder="1,0000" className="input-base w-full pr-8" />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">$</span>
                    </div>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {orderForm.fxRate && fx && Number(orderForm.fxRate) !== fx.usd
                        ? <>Taux saisi par toi (BCE du {fxDateFr(fx.date)} : {fr(fx.usd, 4)}). <button onClick={() => setOrderForm({ ...orderForm, fxRate: '' })} className="font-medium text-brand hover:underline">Reprendre celui de la BCE</button></>
                        : fx ? `Taux de la BCE du ${fxDateFr(fx.date)}. Mets celui de ton avis d’opéré si tu l’as.` : 'Taux de la BCE indisponible pour l’instant : saisis celui de ton avis d’opéré.'}
                    </span>
                  </label>
                )}

                {initial ? (
                  <div className="num flex flex-col gap-2 border-t border-line pt-3 text-[13.5px]">
                    <div className="flex justify-between text-[15px] font-medium text-ink"><span>Prix de revient de la ligne</span><span>{orderUsd ? usdFmt(grossCcy) : eur(gross)}</span></div>
                    <div className="flex justify-between text-ink-muted"><span>Liquidités du compte (inchangées)</span><span>{orderUsd ? usdFmt(cashAfter) : eur(cashAfter)}</span></div>
                  </div>
                ) : (
                <div className="num flex flex-col gap-2 border-t border-line pt-3 text-[13.5px]">
                  <div className="flex justify-between"><span className="text-ink-muted">Montant</span><span className="text-ink">{orderUsd ? usdFmt(grossCcy) : eur(gross)}</span></div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Frais {orderEnv.contract ? (contractPreset(orderEnv.contract.presetId)?.name ?? 'du contrat') : (profile?.name ?? '')} <button onClick={() => setOrderForm({ ...orderForm, autoFees: !orderForm.autoFees, fees: orderForm.autoFees ? (fees * k).toFixed(2) : orderForm.fees })} className="font-medium text-brand hover:underline">{orderForm.autoFees ? 'modifier' : 'auto'}</button></span>
                    {orderForm.autoFees ? <span className="text-ink">{m(fees)}</span> : <DecimalInput step="0.01" value={orderForm.fees} onChange={(e) => setOrderForm({ ...orderForm, fees: e.target.value })} aria-label="Frais" className="input-base w-24 py-1 text-right" />}
                  </div>
                  {offer && orderForm.autoFees && (
                    <label className="-mt-1 flex items-center gap-2 text-ink-muted" title={`Les ETF de la liste Boursomarkets n’ont pas de courtage à l’achat : ceux d’Amundi depuis le 5 octobre 2026, dès ${FREE_ETF.min} €. La vente reste payante. En cas de doute, regarde ton avis d’opéré.`}>
                      <input type="checkbox" checked={offer.on} onChange={(e) => setOrderForm({ ...orderForm, etfFree: e.target.checked })} className="h-4 w-4 accent-brand" />ETF sans frais de courtage</label>
                  )}
                  {orderForm.side === 'buy' && orderDraft.type !== 'SCPI' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">TTF {fr(TTF_RATE, 1)}&nbsp;% · {!orderForm.isin.trim() ? 'ISIN inconnu' : isTtfSubject(orderForm.isin) ? `soumis en ${TTF_YEAR}` : `non soumis en ${TTF_YEAR}`}{' '}
                        <button onClick={() => setOrderForm({ ...orderForm, autoTtf: !orderForm.autoTtf, ttf: orderForm.autoTtf ? (ttf * k).toFixed(2) : orderForm.ttf })} className="font-medium text-brand hover:underline">{orderForm.autoTtf ? 'modifier' : 'auto'}</button></span>
                      {orderForm.autoTtf ? <span className="text-ink">{m(ttf)}</span> : <DecimalInput step="0.01" value={orderForm.ttf} onChange={(e) => setOrderForm({ ...orderForm, ttf: e.target.value })} aria-label="TTF" className="input-base w-24 py-1 text-right" />}
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-[15px] font-medium text-ink"><span>{orderForm.side === 'buy' ? 'Total débité' : 'Montant crédité'}</span><span>{orderUsd ? usdFmt(totalCcy) : eur(total)}</span></div>
                  {orderUsd && <div className="flex justify-between text-ink-muted"><span>Soit en euros, à 1 € = {fr(orderFx, 4)} $</span><span>≈ {eur(total)}</span></div>}
                  {orderForm.side === 'sell' && (
                    !taxedAtSale(orderEnv)
                      ? <div className="text-ink-muted">Pas d’impôt à la vente : l’argent reste dans le {orderEnv.kind}.</div>
                      : gain !== null
                        ? <div className="flex justify-between text-ink-muted"><span>Plus-value {gain < 0 ? '(moins-value)' : ''} · impôt estimé {fr(rate, 1)}&nbsp;%</span><span className={gain > 0 ? 'text-accent-red' : ''}>{eur(gain)} → {eur(tax)}</span></div>
                        : null
                  )}
                  <div className="flex justify-between text-ink-muted"><span>Liquidités après l’ordre</span><span className={cashAfter < 0 ? 'text-accent-red' : ''}>{orderUsd ? usdFmt(cashAfter) : eur(cashAfter)}</span></div>
                </div>
                )}

                {taxUnknown() && (
                  <div role="status" className="rounded-lg bg-warn-bg px-4 py-2 text-[13px] text-ink">
                    <b className="font-medium text-accent-amber">Taxe d’achat pas calculée.</b> Le code ISIN manque : si l’action est concernée, il faut ajouter {fr(TTF_RATE, 1)}{'\u00a0'}%.{' '}
                    {!showManualTicker && <button type="button" onClick={() => setShowManualTicker(true)} className="font-medium text-brand hover:underline">Ajouter l’ISIN</button>}
                  </div>
                )}
                {orderError && <div className="rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{orderError}</div>}

                <div className="win-foot justify-end">
                  <button onClick={close} className="btn border border-line bg-bg-card font-medium text-ink">Annuler</button>
                  <button onClick={() => submitOrder()} className="btn-primary">{initial ? 'Ajouter la ligne' : orderForm.side === 'buy' ? 'Enregistrer l’achat' : 'Enregistrer la vente'}</button>
                </div>
              </div>
          </Modal>
        );
      })()}

      <ContractImport key={contractImport ?? 'none'} open={!!contractImport} envelopeId={contractImport ?? undefined} onClose={() => setContractImport(null)} state={state} set={set} />
      <DividendForm target={dividendFor} envOf={envOf} set={set} onClose={() => setDividendFor(null)}
        lines={scopePositions.map((p) => ({ envelopeId: p.envelopeId!, ticker: p.ticker, name: p.name }))} />
    </>
  );
}
