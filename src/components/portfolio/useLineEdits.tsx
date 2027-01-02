import { useState } from 'react';
import type { AppState, BrokerOrder } from '@/types';
import type { ComputedPosition } from '@/positions';
import { orderCashDelta } from '@/positions';
import { DecimalInput, Modal } from '@/components/ui';
import ExposureEditor, { type ExposureDraft } from '@/components/ExposureEditor';
import { countryFromIsin, countryFromTicker, draftOf, draftToHolding, sectorFromYahoo } from '@/exposure';
import { eur0 } from '@/format';
import { usdFmt } from '@/fx';
import { offerUndo } from '@/undo';
import { officialPrice, useScpiPrices } from '@/scpiPrices';
import { OfficialNote } from '@/components/portfolio/OfficialNote';

interface LineEditsCtx { state: AppState; set: (fn: (p: AppState) => AppState) => void }
/**
 * Changing a line (ticker, name, ISIN, composition) or an operation's security, and deleting a line
 * with its operations: the functions to open each window, and the windows themselves (`modals`).
 */
export function useLineEdits({ state, set }: LineEditsCtx) {
  const [editingOrder, setEditingOrder] = useState<BrokerOrder | null>(null);
  const [editOrderForm, setEditOrderForm] = useState({ ticker: '', name: '', isin: '' });
  const scpiPrices = useScpiPrices();
  const [editOrderError, setEditOrderError] = useState<string | null>(null);
  const [editingPosition, setEditingPosition] = useState<ComputedPosition | null>(null);
  const [editPosForm, setEditPosForm] = useState({ ticker: '', name: '', isin: '', unit: '', draft: { type: 'Action', sector: '', country: '' } as ExposureDraft });
  const [editPosError, setEditPosError] = useState<string | null>(null);
  const [positionToDelete, setPositionToDelete] = useState<ComputedPosition | null>(null);
  const openEditPosition = (pos: ComputedPosition) => {
    const holding = state.holdings.find((h) => h.ticker === pos.ticker && h.envelopeId === pos.envelopeId);
    setEditingPosition(pos);
    const draft = draftOf(holding);
    setEditPosForm({ ticker: pos.ticker, name: pos.name, isin: pos.isin ?? '', unit: holding?.type === 'SCPI' && holding.price > 0 ? String(holding.price) : '', draft });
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
    const unit = Number(editPosForm.unit) || 0, official = officialPrice({ name: newName, ticker: newTicker, isin: newIsin }, scpiPrices);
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
            ...(editPosForm.draft.type === 'SCPI' ? { manualPrice: unit || h.price, price: unit || h.price, ownUnit: unit === official?.price ? undefined : unit && unit !== h.price ? true : h.ownUnit } : {}),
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

  const modals = (
    <>
      {/* Edit position modal */}
      <Modal side open={!!editingPosition} onClose={() => setEditingPosition(null)} title="Modifier la position" maxWidth="max-w-md">
        {editingPosition && (
          <div>
            <p className="text-sm text-ink-muted mb-4">
              Modifier le ticker, le nom et les secteurs pour <span className="font-medium text-ink">{editingPosition.name}</span> ({editingPosition.ticker}). Les changements s'appliquent à toutes les transactions de cette position.
            </p>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Ticker</span>
              <input type="text" value={editPosForm.ticker} onChange={(e) => setEditPosForm({ ...editPosForm, ticker: e.target.value })}
                placeholder="EPA:AI" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Nom</span>
              <input type="text" value={editPosForm.name} onChange={(e) => setEditPosForm({ ...editPosForm, name: e.target.value })}
                placeholder="Air Liquide" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Code ISIN</span>
              <input type="text" value={editPosForm.isin} onChange={(e) => setEditPosForm({ ...editPosForm, isin: e.target.value.toUpperCase() })}
                placeholder="FR0000120074" maxLength={12} className="input-base w-full" />
            </label>
            {editPosForm.draft.type === 'SCPI' && (
              <label className="block mb-3">
                <span className="label-cap block mb-2">Valeur d’une part (€)</span>
                <DecimalInput value={editPosForm.unit} onChange={(e) => setEditPosForm({ ...editPosForm, unit: e.target.value })} placeholder="0,00" className="input-base w-full" />
                <OfficialNote official={officialPrice(editPosForm, scpiPrices)} value={Number(editPosForm.unit) || 0} onTake={(unit) => setEditPosForm({ ...editPosForm, unit })} />
              </label>
            )}
            <div className="mb-3">
              <ExposureEditor value={editPosForm.draft} onChange={(draft) => setEditPosForm({ ...editPosForm, draft })} isin={editPosForm.isin} name={editPosForm.name} />
            </div>
            {editPosError && (
              <div className="mb-3 rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{editPosError}</div>
            )}
            <div className="win-foot justify-end mt-2">
              <button onClick={() => setEditingPosition(null)} className="btn-ghost">Annuler</button>
              <button onClick={submitEditPosition} className="btn-primary">Enregistrer</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit order modal */}
      <Modal side open={!!editingOrder} onClose={() => setEditingOrder(null)} title="Modifier l'ordre" maxWidth="max-w-md">
        {editingOrder && (
          <div>
            <p className="text-sm text-ink-muted mb-4">
              Modifier le ticker et le nom pour l'ordre <span className="font-medium text-ink">{editingOrder.side === 'buy' ? 'Achat' : 'Vente'}</span> du {editingOrder.date}.
            </p>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Ticker</span>
              <input type="text" value={editOrderForm.ticker} onChange={(e) => setEditOrderForm({ ...editOrderForm, ticker: e.target.value })}
                placeholder="EPA:AI" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Nom</span>
              <input type="text" value={editOrderForm.name} onChange={(e) => setEditOrderForm({ ...editOrderForm, name: e.target.value })}
                placeholder="Air Liquide" className="input-base w-full" />
            </label>
            <label className="block mb-3">
              <span className="label-cap block mb-2">Code ISIN</span>
              <input type="text" value={editOrderForm.isin} onChange={(e) => setEditOrderForm({ ...editOrderForm, isin: e.target.value.toUpperCase() })}
                placeholder="FR0000120074" maxLength={12} className="input-base w-full" />
            </label>
            {editOrderError && (
              <div className="mb-3 rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-sm text-accent-red">{editOrderError}</div>
            )}
            <div className="win-foot justify-end mt-2">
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
                Supprimer la position <span className="font-medium text-ink">{positionToDelete.name}</span> ({positionToDelete.ticker}) ?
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

    </>
  );
  return { openEditPosition, openEditOrder, setPositionToDelete, modals };
}
