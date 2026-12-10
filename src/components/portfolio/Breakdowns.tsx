import { useState } from 'react';
import { FileUp } from 'lucide-react';
import type { AppState, BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { eur0 } from '@/format';
import { cashEur } from '@/fx';
import { breakdown, UNKNOWN } from '@/exposure';
import { assetClass } from '@/allocation';
import { statementDue } from '@/todos';
import { fromStatements } from '@/contractApply';
import Donut from '@/components/Donut';
import ExposureMap from '@/components/ExposureMap';
import Repartition, { topItems } from '@/components/Repartition';
import { DividendsCard } from '@/components/Dividends';
import RealFees from '@/components/RealFees';
import ContractEvolution from '@/components/ContractEvolution';
import YearlyPerformance from '@/components/YearlyPerformance';

const card = 'rounded-xl border border-line bg-bg-card';

/** Below the lines: sectors, composition, countries, dividends, fees, and the performance (or the statements' evolution). */
export default function Breakdowns({ state, set, view, viewEnv, positions, scopePositions, scopeCash, holdingOf, envOf, onAddDividend, onImportStatement }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; view: string; viewEnv: BrokerEnvelope | null | undefined;
  positions: ComputedPosition[]; scopePositions: ComputedPosition[]; scopeCash: number;
  holdingOf: (p: ComputedPosition) => Holding | undefined; envOf: (id: string) => BrokerEnvelope | undefined;
  onAddDividend: () => void; onImportStatement: (envelopeId: string) => void;
}) {
  // Country under the mouse, on the map or in the list next to it: both light it up.
  const [countryHover, setCountryHover] = useState<string | null>(null);
  const setContractImport = onImportStatement;
  const setDividendFor = onAddDividend;
  const scopeStocks = scopePositions.reduce((s, p) => s + p.value, 0);
  const repSectors = topItems(breakdown(scopePositions, state.holdings, 'sectors').map((s) => ({ label: s.name, value: s.value, muted: s.name === UNKNOWN })));
  const repCountries = topItems(breakdown(scopePositions, state.holdings, 'countries').map((s) => ({ label: s.name, value: s.value, muted: s.name === UNKNOWN })));
  // What the lines hold (an equity ETF counts as shares, a bond ETF as bonds), then the cash.
  const byClass = new Map<string, number>();
  for (const p of scopePositions) { const c = assetClass(holdingOf(p), p.name); byClass.set(c, (byClass.get(c) ?? 0) + p.value); }
  const repComposition = [
    ...[...byClass].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })),
    { label: 'Liquidités', value: scopeCash, muted: true },
  ].filter((i) => i.value > 0.005);
  // All accounts: how the money is spread between them (lines and cash of each).
  const repAccounts = view === 'all' ? state.brokerEnvelopes
    .map((e) => ({ label: `${e.name}${e.name.toUpperCase().includes(e.kind.toUpperCase()) ? '' : ` (${e.kind})`}`, value: positions.filter((p) => p.envelopeId === e.id).reduce((s, p) => s + p.value, 0) + cashEur(e) }))
    .filter((i) => i.value > 0.005).sort((a, b) => b.value - a.value) : [];
  if (!scopePositions.length) return null;
  return (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
          {repAccounts.length > 1 && (
            <section className={`${card} px-5 py-4`}>
              <h2 className="text-[15px] font-semibold text-ink">Répartition entre les comptes</h2>
              <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(repAccounts.reduce((s, a) => s + a.value, 0))} · titres et liquidités de chaque compte</p>
              <div className="mt-3"><Donut items={repAccounts} /></div>
            </section>
          )}
          <section className={`${card} px-5 py-4`}>
            <h2 className="text-[15px] font-semibold text-ink">Secteurs</h2>
            <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(scopeStocks)} de titres (hors liquidités) · ETF répartis selon leur indice</p>
            <div className="mt-3"><Donut items={repSectors} total={scopeStocks} /></div>
          </section>
          <section className={`${card} px-5 py-4`}>
            <h2 className="text-[15px] font-semibold text-ink">Composition {view === 'all' ? 'des comptes' : 'du compte'}</h2>
            <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(scopeStocks + scopeCash)} · ce que contiennent les lignes (un ETF d’actions compte en actions)</p>
            <div className="mt-3"><Donut items={repComposition} /></div>
          </section>
          <section className={`${card} px-5 py-4 col-span-full`}>
            <h2 className="text-[15px] font-semibold text-ink">Pays</h2>
            <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(scopeStocks)} de titres (hors liquidités) · pays des sociétés, ETF répartis selon leur indice</p>
            <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-center">
              <ExposureMap positions={scopePositions} holdings={state.holdings} hover={countryHover} onHover={setCountryHover} />
              <Repartition items={repCountries} total={scopeStocks} hover={countryHover} onHover={setCountryHover} />
            </div>
          </section>
          <section className={`${card} px-5 py-4`}>
            <DividendsCard state={state} dividends={(state.dividends ?? []).filter((d) => view === 'all' || d.envelopeId === view)} envOf={envOf} set={set}
              onAdd={() => setDividendFor()} />
          </section>
          <section className={`${card} px-5 py-4`}>
            <RealFees envs={view === 'all' ? state.brokerEnvelopes : state.brokerEnvelopes.filter((e) => e.id === view)} state={state} positions={positions} cashEur={cashEur} year={new Date().getFullYear()} />
          </section>
          {viewEnv?.statements?.length ? (
            <section className={`${card} px-5 py-4 col-span-full`}>
              {(() => {
                const last = viewEnv.statements.map((st) => st.date).sort().pop()!;
                return statementDue(last) && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-accent-amber/30 bg-warn-bg px-3.5 py-2.5 text-[13px]">
                    <FileUp className="h-4 w-4 shrink-0 text-accent-amber" />
                    <span className="flex-1 text-ink"><span className="font-semibold text-accent-amber">Nouveau relevé à importer.</span> Ton dernier relevé date du {last.split('-').reverse().join('/')}, il y a plus de 3 mois.</span>
                    <button onClick={() => setContractImport(viewEnv.id)} className="btn-primary text-xs">Importer le relevé</button>
                  </div>
                );
              })()}
              <ContractEvolution statements={viewEnv.statements} onImport={() => setContractImport(viewEnv.id)} />
            </section>
          ) : (
            <section className={`${card} px-5 py-4 col-span-full`}>
              {/* Accounts read from statements have their own evolution: left out here. */}
              <YearlyPerformance title={view === 'all' ? 'Performance par année' : `Performance par année · ${viewEnv?.name ?? ''}`}
                orders={state.brokerOrders.filter((o) => (view === 'all' || o.envelopeId === view) && !fromStatements(state, o.envelopeId))}
                holdings={state.holdings.filter((h) => (view === 'all' || h.envelopeId === view) && !fromStatements(state, h.envelopeId ?? ''))} />
              {view === 'all' && state.brokerEnvelopes.some((e) => e.statements?.length) && <p className="mt-1 text-xs text-ink-muted">Sans {state.brokerEnvelopes.filter((e) => e.statements?.length).map((e) => e.name).join(', ')} : leur évolution vient des relevés de l’assureur (voir le compte).</p>}
            </section>
          )}
        </div>
  );
}
