import { useCallback, useState } from 'react';
import type { AppState } from '@/types';
import InPlace from '@/components/InPlace';
import History from '@/components/portfolio/History';
import RealizedCard from '@/components/portfolio/RealizedCard';
import { closedGain, reopenAccount, reopenShort } from '@/closeAccount';
import { dayFr } from '@/chartDates';
import { offerUndo } from '@/undo';
import { eur } from '@/format';

/** « Comptes fermés »: what each one brought, its sales and history, and « Rouvrir » when it was closed by mistake. */
export default function ClosedAccounts({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const hide = useCallback(() => setShown(null), []);
  const [short, setShort] = useState<{ id: string; name: string } | null>(null);
  const closed = state.brokerEnvelopes.filter((e) => e.closed).sort((a, b) => b.closed!.date.localeCompare(a.closed!.date));
  const seen = closed.find((e) => e.id === shown);
  if (!closed.length) return null;
  const reopen = (id: string, name: string) => {
    const missing = reopenShort(state, id);
    if (missing) { setShort({ id, name: missing }); return; }
    setShort(null);
    offerUndo(`Compte ${name} rouvert`, state);
    set((p) => reopenAccount(p, id));
  };
  return (
    <section aria-label="Comptes fermés" className="mt-4 border-t-[1.5px] border-line pt-3">
      <h3 className="mb-2 text-[13.5px] font-semibold text-ink-muted">Comptes fermés</h3>
      {closed.map((e) => {
        const gain = closedGain(state, e), c = e.closed!;
        return (
          <div key={e.id} className="mt-2 rounded-xl border-[1.5px] border-line-soft px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13.5px]">
              <span className="min-w-[170px]"><b className="block text-[15px] font-semibold text-ink">{e.name}</b><span className="text-[12.5px] text-ink-muted">fermé le {dayFr(c.date)} {c.date.slice(0, 4)}</span></span>
              <span className="num text-ink-muted">Reçu <b className="font-semibold text-ink">{eur(c.received)}</b></span>
              <span className="num text-ink-muted" title="Ventes et dividendes notés dans l’appli, moins l’impôt et les frais de la fermeture">Gain après impôt et frais <b className={`font-semibold ${gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain >= 0 ? '+' : '−'}{eur(Math.abs(gain))}</b></span>
              <span className="flex gap-4 font-semibold text-brand">
                <button onClick={() => setShown(shown === e.id ? null : e.id)} aria-expanded={shown === e.id} className="hover:underline">Ventes et gains</button>
                <button onClick={() => reopen(e.id, e.name)} title="Annule la fermeture : les lignes et les liquidités reviennent, les versements notés sont retirés" className="hover:underline">Rouvrir</button>
              </span>
            </div>
            {short?.id === e.id && <p role="alert" className="mt-1.5 text-[12.5px] text-accent-red">L’argent versé à la fermeture n’est plus sur {short.name} : impossible de le reprendre.</p>}
            {seen?.id === e.id && <div className="mt-3"><InPlace label={`${e.name} · ventes et gains`} onClose={hide}><div className="flex flex-col gap-4">
              <RealizedCard state={state} envelopeId={e.id} />
              <History bare orders={state.brokerOrders.filter((o) => o.envelopeId === e.id).sort((a, b) => b.date.localeCompare(a.date))} view={e.id} envelopes={state.brokerEnvelopes} onEdit={() => {}} onDelete={() => {}} onOwned={() => {}} />
            </div></InPlace></div>}
          </div>
        );
      })}
    </section>
  );
}
