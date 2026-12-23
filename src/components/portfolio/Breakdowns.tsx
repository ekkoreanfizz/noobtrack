import { CustomBlocks } from '@/components/CustomBlocks';
import { isContractKind } from '@/contracts';
import UpcomingDividends from '@/components/portfolio/UpcomingDividends';
import DividendProjection from '@/components/portfolio/DividendProjection';
import DividendSimple from '@/components/portfolio/DividendSimple';
import { useState } from 'react';
import { FileUp } from 'lucide-react';
import type { AppState, BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { eur0 } from '@/format';
import { cashEur } from '@/fx';
import { assetClass } from '@/allocation';
import { statementDue } from '@/todos';
import { fromStatements } from '@/contractApply';
import Donut, { ringFor } from '@/components/Donut';
import { countryItems, exposurePositions, LINE_KIND_LABEL, lineKind, outside, sectorItems } from '@/exposureLines';
import LineKindPicker, { useLineKind } from '@/components/portfolio/LineKindPicker';
import ExposureMap, { MAP_BLUE } from '@/components/ExposureMap';
import Repartition from '@/components/Repartition';
import SectorRing from '@/components/portfolio/SectorRing';
import { DASH_FRAME, DashCard, DashTitle } from '@/components/dashboard/DashCard';
import FundSources from '@/components/portfolio/FundSources';
import FundOverlap, { overlapOf } from '@/components/portfolio/FundOverlap';
import FundCosts, { fundCosts } from '@/components/portfolio/FundCosts';
import RealizedCard from '@/components/portfolio/RealizedCard';
import { realizedGains } from '@/realized';
import { DividendsCard } from '@/components/Dividends';
import RealFees from '@/components/RealFees';
import ContractEvolution from '@/components/ContractEvolution';
import PerformanceCurve from '@/components/PerformanceCurve';

const card = DASH_FRAME;
export const BREAKDOWN_LABELS: Record<string, string> = { avenir: 'Dividendes à venir', projection: 'Projection des dividendes', secteurs: 'Secteurs', composition: 'Composition', pays: 'Pays', realise: 'Plus-values réalisées', recoupement: 'ETF qui se recoupent', couts: 'Coût de tes ETF', dividendes: 'Dividendes reçus', frais: 'Frais réels', evolution: 'Évolution du contrat', courbe: 'Évolution détaillée' };
/** Cards hidden by default since 1.9.0 (the band and « À savoir » say the essentials); « Personnaliser » brings them back. */
export const BREAKDOWN_EXTRAS = ['composition', 'realise', 'recoupement', 'couts', 'dividendes', 'frais', 'courbe'];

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
  // Sectors and countries: without gold and commodities, which have neither (like cash).
  // Worked out on all the lines, or only the ETF and funds, or only the shares (pills shown when there are both).
  const [kindPick, setKind] = useLineKind();
  const sum = (k: 'etf' | 'stock') => scopePositions.filter((p) => lineKind(holdingOf(p)) === k).reduce((s, p) => s + p.value, 0);
  const amounts = { all: scopeStocks, etf: sum('etf'), stock: sum('stock') };
  const both = amounts.etf > 0 && amounts.stock > 0;
  const kind = both ? kindPick : 'all';
  const expo = exposurePositions(kind === 'all' ? scopePositions : scopePositions.filter((p) => lineKind(holdingOf(p)) === kind), state.holdings);
  const of = kind === 'all' ? '' : ` · ${LINE_KIND_LABEL[kind]}`;
  const repSectors = sectorItems(expo.kept, state.holdings);
  const repCountries = countryItems(expo.kept, state.holdings);
  // What the lines hold (an equity ETF counts as shares, a bond ETF as bonds), then the cash.
  const byClass = new Map<string, number>();
  for (const p of scopePositions) { const c = assetClass(holdingOf(p), p.name); byClass.set(c, (byClass.get(c) ?? 0) + p.value); }
  const repComposition = [
    ...[...byClass].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })),
    { label: 'Liquidités', value: scopeCash, muted: true },
  ].filter((i) => i.value > 0.005);
  if (!scopePositions.length) return null;
  const scope = view === 'all' ? '(tous comptes)' : `du ${viewEnv?.name ?? 'compte'}`;
  return (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))]">
          {both && <LineKindPicker kind={kind} onChange={setKind} amounts={amounts} />}
          <CustomBlocks blocks={[
            ...(view !== 'all' && viewEnv && !isContractKind(viewEnv.kind) ? [{ id: 'avenir', label: 'Dividendes à venir', wide: true, node: <UpcomingDividends state={state} envelopeId={view} /> }] : []),
            { id: 'pays', label: 'Pays', wide: true, node: (
          <DashCard label="Pays" className="col-span-full">
            <DashTitle title={`Pays · où sont tes entreprises ${scope}`} right={<span className="num hidden text-[12.5px] text-ink-muted sm:inline">sur {eur0(expo.total)} de titres{of} ({outside(expo.apart)})</span>} />
            <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-8">
              <ExposureMap positions={expo.kept} holdings={state.holdings} hover={countryHover} onHover={setCountryHover} />
              <div>
                <Repartition items={repCountries} total={expo.total} hover={countryHover} onHover={setCountryHover} color={MAP_BLUE} hint="Clique sur un pays pour voir tes lignes dedans." />
                <FundSources holdings={state.holdings.filter((h) => view === 'all' || h.envelopeId === view)} set={set} />
              </div>
            </div>
          </DashCard>
            ) },
            { id: 'secteurs', label: 'Secteurs', wide: true, node: (
          <DashCard label="Secteurs" className="col-span-full">
            <DashTitle title={`Secteurs ${scope}`} right={<span className="num hidden text-[12.5px] text-ink-muted sm:inline">sur {eur0(expo.total)} de titres{of}{kind === 'stock' ? '' : ' · ETF selon leur indice'}</span>} />
            <div className="mt-4"><SectorRing items={repSectors} total={expo.total} /></div>
          </DashCard>
            ) },
            ...(view === 'all' ? [{ id: 'avenir', label: 'Dividendes à venir', node: <UpcomingDividends state={state} compact /> }] : []),
            { id: 'composition', label: 'Composition', node: (
          <section className={`${card} flex flex-col px-5 py-4`}>
            <h2 className="text-[15px] font-semibold text-ink">Composition {view === 'all' ? 'des comptes' : 'du compte'}</h2>
            <p className="num mt-0.5 text-[13px] text-ink-muted">Sur {eur0(scopeStocks + scopeCash)} · ce que contiennent les lignes (un ETF d’actions compte en actions)</p>
            {/* Centred in its card and as big as the sectors' ring next to it, so it doesn't look tiny beside it. */}
            <div className="mt-3 flex flex-1 items-center"><div className="w-full"><Donut items={repComposition} ring={ringFor(repSectors.filter((i) => i.value > 0.005).length)} /></div></div>
          </section>
            ) },
            ...(realizedGains(state).lines.some((l) => view === 'all' || l.envelopeId === view) ? [{ id: 'realise', label: 'Plus-values réalisées', node: <section className={`${card} px-5 py-4`}><RealizedCard state={state} envelopeId={view === 'all' ? undefined : view} /></section> }] : []),
            ...(overlapOf(scopePositions, state.holdings).same.length >= 2 ? [{ id: 'recoupement', label: 'ETF qui se recoupent', node: <section className={`${card} px-5 py-4`}><FundOverlap positions={scopePositions} holdings={state.holdings} /></section> }] : []),
            ...(fundCosts(scopePositions, state.holdings).list.length > 0 ? [{ id: 'couts', label: 'Coût de tes ETF', node: <section className={`${card} px-5 py-4`}><FundCosts positions={scopePositions} holdings={state.holdings} /></section> }] : []),
            { id: 'dividendes', label: 'Dividendes reçus', node: (
          <section className={`${card} px-5 py-4`}>
            <DividendsCard state={state} dividends={(state.dividends ?? []).filter((d) => view === 'all' || d.envelopeId === view)} envOf={envOf} set={set}
              onAdd={() => setDividendFor()} />
          </section>
            ) },
            ...(view === 'all' ? [{ id: 'projection', label: 'Projection des dividendes', wide: true, node: localStorage.getItem('noobtrack-maquette') === 'divsimple' ? <DividendSimple state={state} /> : <DividendProjection state={state} /> }] : []),
            { id: 'frais', label: 'Frais réels', node: (
          <section className={`${card} px-5 py-4`}>
            <RealFees envs={view === 'all' ? state.brokerEnvelopes : state.brokerEnvelopes.filter((e) => e.id === view)} state={state} positions={positions} cashEur={cashEur} year={new Date().getFullYear()} />
          </section>
            ) },
            { id: 'evolution', label: 'Évolution du contrat', wide: true, node: (viewEnv?.statements?.length ? (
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
          ) : null) },
            { id: 'courbe', label: 'Évolution détaillée', wide: true, node: (
            <section className={`${card} px-5 py-4 col-span-full`}>
              {/* Accounts read from statements have their own evolution: left out here. */}
              <PerformanceCurve title={view === 'all' ? 'Évolution de tes titres' : `Évolution · ${viewEnv?.name ?? ''}`}
                orders={state.brokerOrders.filter((o) => (view === 'all' || o.envelopeId === view) && !fromStatements(state, o.envelopeId))}
                holdings={state.holdings.filter((h) => (view === 'all' || h.envelopeId === view) && !fromStatements(state, h.envelopeId ?? ''))} />
              {view === 'all' && state.brokerEnvelopes.some((e) => e.statements?.length) && <p className="mt-1 text-xs text-ink-muted">Sans {state.brokerEnvelopes.filter((e) => e.statements?.length).map((e) => e.name).join(', ')} : leur évolution vient des relevés de l’assureur (voir le compte).</p>}
            </section>
          ) },
          ]} />
        </div>
  );
}
