import { CustomBlocks } from '@/components/CustomBlocks';
import { useState, type ReactNode } from 'react';
import { FileUp } from 'lucide-react';
import type { AppState, BrokerEnvelope, Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { eur, eur0, fr } from '@/format';
import FoldCard from '@/components/FoldCard';
import { cashEur } from '@/fx';
import { assetClass } from '@/allocation';
import { statementDue } from '@/todos';
import { fromStatements } from '@/contractApply';
import Donut, { ringFor } from '@/components/Donut';
import { subSectorItems } from '@/industries';
import { useIndustries } from '@/useIndustries';
import { activityIndex, sectorDetail } from '@/fundActivities';
import { useIndexActivities } from '@/useIndexActivities';
import Help from '@/components/analysis/Help';
import { fundNames } from '@/fundName';
import { useLocalStorage } from '@/useLocalStorage';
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
import RealFees, { realFees } from '@/components/RealFees';
import ContractEvolution from '@/components/ContractEvolution';
import PerformanceCurve from '@/components/PerformanceCurve';
import PerformanceDetail from '@/components/portfolio/PerformanceDetail';

const card = DASH_FRAME;
export const BREAKDOWN_LABELS: Record<string, string> = { comptes: 'Tes comptes', projection: 'Projection des dividendes', secteurs: 'Secteurs', composition: 'Composition', pays: 'Pays', realise: 'Plus-values réalisées', recoupement: 'ETF qui se recoupent', dividendes: 'Dividendes reçus', performance: 'Performance détaillée', frais: 'Frais', evolution: 'Évolution du contrat', courbe: 'Évolution détaillée' };
/** Over all the accounts, shown in the tabs Dividendes and Mon risque, or in « Performance détaillée ». */
export const IN_TABS = ['projection', 'dividendes', 'courbe', 'recoupement'];
/** Cards hidden by default since 1.9.0 (the band and « À savoir » say the essentials); « Personnaliser » brings them back. */
export const BREAKDOWN_EXTRAS = ['realise', 'recoupement', 'dividendes', 'courbe'];
/** Hidden by default from 1.9.0 to 1.9.22, shown again since they take one line. */
export const BREAKDOWN_BACK = ['composition', 'couts', 'frais'];

/** Below the lines: sectors, composition, countries, dividends, fees, and the performance (or the statements' evolution). */
export default function Breakdowns({ state, set, view, viewEnv, positions, scopePositions, scopeCash, holdingOf, envOf, onAddDividend, onImportStatement, onOpenLine, onDividends, accounts, sectorsHidden }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; view: string; viewEnv: BrokerEnvelope | null | undefined;
  positions: ComputedPosition[]; scopePositions: ComputedPosition[]; scopeCash: number;
  holdingOf: (p: ComputedPosition) => Holding | undefined; envOf: (id: string) => BrokerEnvelope | undefined;
  onAddDividend: () => void; onImportStatement: (envelopeId: string) => void;
  onOpenLine: (p: ComputedPosition) => void; onDividends: () => void;
  /** Over all the accounts: the card « Tes comptes », above the sectors. */
  accounts?: ReactNode;
  sectorsHidden: boolean;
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
  const [sub, setSub] = useLocalStorage<{ on: boolean }>('noobtrack-sous-secteurs', { on: false });
  const { industries } = useIndustries(scopePositions.filter((p) => lineKind(holdingOf(p)) === 'stock').map((p) => p.ticker), sub.on);
  const expo = exposurePositions(kind === 'all' ? scopePositions : scopePositions.filter((p) => lineKind(holdingOf(p)) === kind), state.holdings);
  const canSub = amounts.etf + amounts.stock > 0, withFunds = canSub && sub.on && kind !== 'stock' && amounts.etf > 0;
  // The funds' sub-sectors come from their indices; the shares alone keep their own list, with the names of the companies.
  const { indices, reading, missing } = useIndexActivities(expo.kept.flatMap((p) => activityIndex(holdingOf(p))?.id ?? []), withFunds);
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
  const year = new Date().getFullYear(), feeEnvs = view === 'all' ? state.brokerEnvelopes : state.brokerEnvelopes.filter((e) => e.id === view);
  const costs = fundCosts(scopePositions, state.holdings), fees = realFees(feeEnvs, state, positions, cashEur, year);
  const perYear = fees.reduce((s, r) => s + r.yearly, 0);
  const feesText = [`${eur(fees.reduce((s, r) => s + r.paid, 0))} payés en ${year}`, ...(perYear > 0.005 ? [`gestion : environ ${eur0(perYear)} par an`] : []), ...(costs.avg !== null ? [`dans tes ETF : environ ${eur0(costs.yearly)} par an`] : [])].join(' · ');
  if (!scopePositions.length) return accounts ? <div className="custom-grid"><div data-width="full" className="contents">{accounts}</div></div> : null;
  // One choice for the sectors and the countries, in the sectors' card. Its amounts say what they are worked out on: not written again in the titles.
  const picker = both && <LineKindPicker kind={kind} onChange={setKind} amounts={amounts} />;
  const basis = [...(picker ? [] : [`sur ${eur0(expo.total)} de titres`]), ...(kind === 'stock' || (canSub && sub.on) ? [] : ['ETF selon leur indice'])].join(' · ');
  const subPicker = canSub && <span role="radiogroup" aria-label="Détail des secteurs" className="flex shrink-0 rounded-full bg-bg-hover p-[3px]">
    {[false, true].map((on) => <button key={String(on)} type="button" role="radio" aria-checked={sub.on === on} onClick={() => setSub({ on })} className={`rounded-full px-3 py-1 text-[12.5px] ${sub.on === on ? 'bg-brand font-medium text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{on ? 'Sous-secteurs' : 'Secteurs'}</button>)}
  </span>;
  const detail = withFunds ? sectorDetail(expo.kept, state.holdings, industries, indices) : null;
  const ring = <>
    <SectorRing key={`${sub.on}${!!detail}`} items={detail?.items ?? (canSub && sub.on ? subSectorItems(expo.kept, state.holdings, industries) : repSectors)} total={expo.total} sub={canSub && sub.on} detail={!!detail} />
    {detail && (reading || missing || detail.asOf) && <p className="mt-2 text-[12px] text-ink-muted">
      {reading ? 'Lecture des sous-secteurs de tes ETF…' : missing ? 'Les sous-secteurs de certains ETF n’ont pas pu être lus : nouvel essai à la prochaine ouverture de l’appli.' : <>Listes d’entreprises de State Street au {detail.asOf!.split('-').reverse().join('/')}{detail.estimated.length > 0 && <> · {detail.estimated.length === 1 ? '1 fonds estimé' : `${detail.estimated.length} fonds estimés`}
        <Help text={`Ces fonds suivent une variante d’un grand indice (ESG par exemple) et leur liste n’est pas lue ici. Leurs secteurs sont les leurs, mais chaque secteur est découpé comme dans l’indice normal : les sous-secteurs peuvent s’écarter un peu de la réalité.\n\n${[...fundNames(detail.estimated).values()].join('\n')}`} /></>}</>}
    </p>}
  </>;
  const map = (
    <div className="map-and-list">
      <ExposureMap positions={expo.kept} holdings={state.holdings} hover={countryHover} onHover={setCountryHover} />
      <div>
        <Repartition items={repCountries} total={expo.total} hover={countryHover} onHover={setCountryHover} color={MAP_BLUE} hint="Clique sur un pays pour voir tes lignes dedans." />
        <FundSources holdings={state.holdings.filter((h) => view === 'all' || h.envelopeId === view)} set={set} />
      </div>
    </div>
  );
  return (
        <div className="custom-grid">
          <CustomBlocks blocks={[
            ...(accounts ? [{ id: 'comptes', label: 'Tes comptes', width: 'full' as const, node: accounts }] : []),
            ...(view === 'all' ? [
              { id: 'secteurs', label: 'Secteurs', width: 'half' as const, node: (
          <DashCard label="Secteurs">
            <DashTitle title={`Secteurs${of}`} right={<span className="flex items-center gap-4"><span className="num wide-only text-[12.5px] text-ink-muted">{basis}</span>{subPicker}</span>} />
            {picker && <div className="mt-2">{picker}</div>}
            <div className="mt-3">{ring}</div>
          </DashCard>
              ) },
              { id: 'pays', label: 'Pays', width: 'half' as const, node: (
          <DashCard label="Pays">
            <DashTitle title={`Pays${of}`} right={expo.apart > 0.005 && <span className="num wide-only text-[12.5px] text-ink-muted">{outside(expo.apart)}</span>} />
            {sectorsHidden && picker && <div className="mt-3">{picker}</div>}
            <div className="mt-4">{map}</div>
          </DashCard>
              ) },
            // In an account, both on one line until opened: the page of all the accounts already shows them.
            ] : [{ id: 'secteurs', label: 'Secteurs et pays', width: 'full' as const, node: (
          <FoldCard id="secteurs-pays" title={`Secteurs et pays du ${viewEnv?.name ?? 'compte'}`} summary={[...repSectors.filter((i) => !i.muted).slice(0, 2), ...repCountries.filter((i) => !i.muted).slice(0, 2)].map((i) => `${i.label} ${fr((i.value / expo.total) * 100, 0)}\u00a0%`).join(' · ')}>
            {picker}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><h3 className="text-[14px] font-semibold text-ink">Secteurs</h3><span className="flex items-center gap-4"><span className="num wide-only text-[12.5px] text-ink-muted">{basis}</span>{subPicker}</span></div>
            <div className="mt-3">{ring}</div>
            <h3 className="mt-6 border-t border-line pt-4 text-[14px] font-semibold text-ink">Pays</h3>
            <div className="mt-2">{map}</div>
          </FoldCard>
            ) }]),
            // Shares and cash only: the band's bar already says it, and there « Actions » leaves the ETF out.
            ...([...byClass.keys()].every((c) => c === 'Actions') ? [] : [{ id: 'composition', label: 'Composition', width: 'half' as const, small: true, node: (
          <FoldCard id="composition" title="Composition" summary={repComposition.map((i) => `${i.label} ${fr((i.value / (scopeStocks + scopeCash)) * 100, 1)}\u00a0%`).join(' · ')}>
            <p className="num text-[13px] text-ink-muted">Sur {eur0(scopeStocks + scopeCash)} · ce que contiennent les lignes (un ETF d’actions compte en actions)</p>
            <div className="mt-3 max-w-[620px]"><Donut items={repComposition} ring={ringFor(repSectors.filter((i) => i.value > 0.005).length)} /></div>
          </FoldCard>
            ) }]),
            ...(view === 'all' ? [{ id: 'performance', label: 'Performance détaillée', width: 'half' as const, small: true, node: (
          <FoldCard id="performance" title="Performance détaillée" summary="Ce que chaque titre rapporte, et toi face à un indice">
            <PerformanceDetail state={state} onDividends={onDividends} onOpenLine={onOpenLine} />
          </FoldCard>
            ) }] : []),
            { id: 'frais', label: 'Frais', width: 'half' as const, small: true, node: (
          <FoldCard id="frais" title="Frais" summary={feesText}>
            <div className="grid items-start gap-x-8 gap-y-6 [grid-template-columns:repeat(auto-fit,minmax(min(400px,100%),1fr))]">
              <RealFees envs={feeEnvs} state={state} positions={positions} cashEur={cashEur} year={year} />
              {costs.list.length > 0 && <FundCosts positions={scopePositions} holdings={state.holdings} />}
            </div>
          </FoldCard>
            ) },
            ...(realizedGains(state).lines.some((l) => view === 'all' || l.envelopeId === view) ? [{ id: 'realise', label: 'Plus-values réalisées', width: 'half' as const, node: <RealizedCard state={state} envelopeId={view === 'all' ? undefined : view} /> }] : []),
            ...(overlapOf(scopePositions, state.holdings).same.length >= 2 ? [{ id: 'recoupement', label: 'ETF qui se recoupent', width: 'full' as const, node: <section className={`${card} px-6 py-4`}><FundOverlap positions={scopePositions} holdings={state.holdings} /></section> }] : []),
            { id: 'dividendes', label: 'Dividendes reçus', width: 'half' as const, node: (
          <section className={`${card} px-6 py-4`}>
            <DividendsCard state={state} dividends={(state.dividends ?? []).filter((d) => view === 'all' || d.envelopeId === view)} envOf={envOf} set={set}
              onAdd={() => setDividendFor()} />
          </section>
            ) },
            { id: 'evolution', label: 'Évolution du contrat', width: 'full' as const, node: (viewEnv?.statements?.length ? (
            <section className={`${card} px-6 py-4 col-span-full`}>
              {(() => {
                const last = viewEnv.statements.map((st) => st.date).sort().pop()!;
                return statementDue(last) && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-accent-amber/30 bg-warn-bg px-4 py-2 text-[13px]">
                    <FileUp className="h-4 w-4 shrink-0 text-accent-amber" />
                    <span className="flex-1 text-ink"><span className="font-medium text-accent-amber">Nouveau relevé à importer.</span> Ton dernier relevé date du {last.split('-').reverse().join('/')}, il y a plus de 3 mois.</span>
                    <button onClick={() => setContractImport(viewEnv.id)} className="btn-primary text-xs">Importer le relevé</button>
                  </div>
                );
              })()}
              <ContractEvolution statements={viewEnv.statements} onImport={() => setContractImport(viewEnv.id)} />
            </section>
          ) : null) },
            { id: 'courbe', label: 'Évolution détaillée', width: 'full' as const, node: (
            <section className={`${card} px-6 py-4 col-span-full`}>
              {/* Accounts read from statements have their own evolution: left out here. */}
              <PerformanceCurve title={`Évolution · ${viewEnv?.name ?? ''}`} envelopes={state.brokerEnvelopes} dividends={state.dividends}
                orders={state.brokerOrders.filter((o) => (view === 'all' || o.envelopeId === view) && !fromStatements(state, o.envelopeId))}
                holdings={state.holdings.filter((h) => (view === 'all' || h.envelopeId === view) && !fromStatements(state, h.envelopeId ?? ''))} />
            </section>
          ) },
          ].filter((b) => (view !== 'all' || !IN_TABS.includes(b.id)) && (b.id !== 'evolution' || !!viewEnv?.statements?.length))} />
        </div>
  );
}
