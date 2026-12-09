import { useMemo } from 'react';
import { Building2, Briefcase } from 'lucide-react';
import type { AppState, EnvelopeKind } from '@/types';
import { eur0 } from '@/format';
import { Panel } from '@/components/ui';

export default function EmployeeSavings({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const employeeEnvelopes = state.envelopes.filter((e) => e.kind === 'entreprise');
  const total = useMemo(
    () => employeeEnvelopes.reduce((s, e) => s + e.balance, 0),
    [employeeEnvelopes],
  );

  const setEnvelopeBalance = (id: string, raw: string) => {
    const v = raw === '' ? 0 : Math.max(0, Number(raw));
    set((p) => ({
      ...p,
      envelopes: p.envelopes.map((e) => (e.id === id ? { ...e, balance: v } : e)),
    }));
  };

  return (
    <div className="space-y-5">
      {/* KPI */}
      <div className="card p-4 flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-purple-500/10 border border-purple-500/30 shrink-0">
          <Briefcase className="h-5 w-5 text-purple-400" />
        </div>
        <div>
          <span className="label-cap">Total Épargne Salariale</span>
          <div className="num text-2xl font-bold text-ink mt-0.5">{eur0(total)}</div>
        </div>
      </div>

      {/* Accounts */}
      <Panel title="Plans d'épargne salariale" subtitle="PEE, PERCO, PER Collectif" bodyClass="p-4">
        {employeeEnvelopes.length === 0 ? (
          <div className="py-8 text-center text-ink-faint text-sm">
            Aucun plan d'épargne salariale configuré.
          </div>
        ) : (
          <div className="space-y-2">
            {employeeEnvelopes.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-ink-faint" />
                  <span className="text-sm text-ink-muted">{e.name}</span>
                </div>
                <input
                  type="number"
                  value={e.balance || ''}
                  onChange={(ev) => setEnvelopeBalance(e.id, ev.target.value)}
                  className="num w-32 rounded-md bg-bg-input border border-line px-2 py-1.5 text-sm text-right text-ink outline-none focus:border-brand"
                  placeholder="0"
                />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
