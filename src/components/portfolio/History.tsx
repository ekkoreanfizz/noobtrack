import GlideBox from '@/components/GlideBox';
import { useState } from 'react';
import { Search } from 'lucide-react';
import type { BrokerEnvelope, BrokerOrder } from '@/types';
import { eur, fr, plural, qty } from '@/format';
import { usdFmt } from '@/fx';
import { RowMenu } from '@/components/ui';
import { orderAmount, typeLabel } from '@/components/portfolio/orders';

const card = 'rounded-xl border border-line bg-bg-card';

/** History of the operations of the account (or of all accounts), the latest first, with a search. */
export default function History({ orders, view, envelopes, onEdit, onDelete, onOwned, bare }: {
  /** Inside a frame that is already drawn: ten operations at once, without a second frame. */ bare?: boolean;
  orders: BrokerOrder[]; view: string; envelopes: BrokerEnvelope[];
  onEdit: (o: BrokerOrder) => void; onDelete: (o: BrokerOrder) => void; onOwned: (o: BrokerOrder, owned: boolean) => void;
}) {
  const [histQuery, setHistQuery] = useState('');
  const [showEnvHistory, setShowEnvHistory] = useState(false);
  const scopeOrders = orders;
  const state = { brokerEnvelopes: envelopes };
  const money = (v: number, envId?: string, d = 2) => (envId && envelopes.find((e) => e.id === envId)?.currency === 'USD' ? usdFmt(v, d) : eur(v, d));
  const signedMoney = (v: number, envId?: string) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v), envId)}`;
  const openEditOrder = onEdit;
  const deleteOrder = onDelete;
  // Search in the history: name, ticker, ISIN, kind, date (as written, 12/03/2026 or 03/2026) or amount (1234,5 or 1 234,50).
  const histOrders = (() => {
    const q = histQuery.trim().toLowerCase();
    if (!q) return scopeOrders;
    const qNum = q.replace(/[\s\u00a0\u202f€$]/g, '').replace(',', '.');
    return scopeOrders.filter((o) => {
      const text = `${o.name} ${o.ticker} ${o.isin ?? ''} ${typeLabel(o)} ${o.date.split('-').reverse().join('/')}`.toLowerCase();
      if (text.includes(q)) return true;
      const amt = Math.abs(orderAmount(o));
      return /^\d+(\.\d+)?$/.test(qNum) && (amt.toFixed(2).includes(qNum) || String(+amt.toFixed(2)).includes(qNum));
    });
  })();

  const few = bare ? 10 : 3;
  if (!scopeOrders.length) return bare ? <p className="text-[13.5px] text-ink-muted">Aucune opération notée.</p> : null;
  const rows = histQuery ? histOrders : showEnvHistory ? scopeOrders : scopeOrders.slice(0, few);
  return (
        <section className={bare ? '' : `${card} px-5 py-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">Historique <span className="font-normal text-ink-muted">· {plural(scopeOrders.length, 'opération')}</span></h2>
            <div className="flex items-center gap-3">
              {scopeOrders.length > 3 && (
                <label className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input type="search" value={histQuery} onChange={(e) => setHistQuery(e.target.value)} placeholder="Nom, date, montant…" aria-label="Chercher dans l’historique" className="input-base w-52 py-1.5 pl-8 text-[13px]" />
                </label>
              )}
              {scopeOrders.length > few && !histQuery && <button onClick={() => setShowEnvHistory((s) => !s)} className="text-[13px] font-semibold text-brand hover:underline">{showEnvHistory ? 'Réduire' : 'Tout afficher ›'}</button>}
            </div>
          </div>
          {histQuery && <p className="mt-1 text-xs text-ink-muted">{plural(histOrders.length, 'opération trouvée', 'opérations trouvées')}</p>}
          <GlideBox className="mt-2" order={rows.map((o) => o.id).join()} quiet={!!histQuery}>
            {rows.map((o) => {
              const amt = orderAmount(o);
              const cashFlow = o.ticker === 'DEPOT' || o.ticker === 'DCA';
              return (
                <div key={o.id} data-glide={o.id} className="num grid grid-cols-[84px_84px_minmax(0,1fr)_auto_28px] items-center gap-3 border-t border-line py-2.5 text-sm">
                  <span className="text-ink-muted">{o.date.split('-').reverse().join('/')}</span>
                  <span className={`text-xs font-semibold ${cashFlow ? 'text-gain' : o.side === 'buy' ? 'text-accent-blue' : 'text-accent-amber'}`}>{typeLabel(o)}</span>
                  <span className="truncate text-ink">{cashFlow ? (view === 'all' ? state.brokerEnvelopes.find((e) => e.id === o.envelopeId)?.name : 'Liquidités') + (o.owned ? ' · déjà à toi, pas de l’épargne' : '') : `${o.name} · ${qty(o.qty)} × ${o.currency === 'USD' && o.priceCcy ? `${usdFmt(o.priceCcy)} (1 € = ${fr(o.fxRate ?? 0, 4)} $)` : eur(o.price)}`}</span>
                  <span className={`text-right font-medium ${amt >= 0 ? 'text-gain' : 'text-ink'}`}>{signedMoney(amt, o.envelopeId)}</span>
                  {/* Closed account: its operations are undone together, with « Rouvrir ». */}
                  {envelopes.find((e) => e.id === o.envelopeId)?.closed ? <span /> : <RowMenu label="Plus d’actions sur cette opération" items={[
                    ...(cashFlow ? [] : [{ label: 'Modifier le titre (ticker, nom, ISIN)', onClick: () => openEditOrder(o) }]),
                    ...(cashFlow && amt > 0 ? [o.owned ? { label: 'Compter comme de l’épargne', onClick: () => onOwned(o, false) } : { label: 'Argent déjà à toi (vente d’un bien…)', onClick: () => onOwned(o, true) }] : []),
                    { label: 'Supprimer l’opération', danger: true, onClick: () => deleteOrder(o) },
                  ]} />}
                </div>
              );
            })}
          </GlideBox>
        </section>
  );
}
