import type { AppState, BrokerEnvelope } from '@/types';

/** « Tous mes comptes », or one of them: what the tab counts. Nothing to choose with a single account. */
export default function ScopePills({ envs, value, onChange }: { envs: BrokerEnvelope[]; value: string; onChange: (id: string) => void }) {
  if (envs.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Compte" className="flex flex-wrap gap-2">
      {[{ id: 'all', name: 'Tous mes comptes' }, ...envs].map((e) => (
        <button key={e.id} type="button" role="radio" aria-checked={value === e.id} onClick={() => onChange(e.id)}
          className={`rounded-full border-[1.5px] px-3.5 py-1 text-[13px] font-semibold ${value === e.id ? 'border-brand bg-brand text-on-brand' : 'border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover'}`}>{e.name}</button>
      ))}
    </div>
  );
}

/** The state with only these accounts: every card then counts them alone. */
export function onlyAccounts(state: AppState, ids: Set<string>): AppState {
  return {
    ...state,
    brokerEnvelopes: state.brokerEnvelopes.filter((e) => ids.has(e.id)),
    brokerOrders: state.brokerOrders.filter((o) => ids.has(o.envelopeId)),
    holdings: state.holdings.filter((h) => ids.has(h.envelopeId ?? '')),
    dividends: (state.dividends ?? []).filter((d) => ids.has(d.envelopeId)),
  };
}
