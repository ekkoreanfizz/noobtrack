import MissingQuotes from '@/components/MissingQuotes';
import AllocationCard from '@/components/AllocationCard';
import NetWorthCard from '@/components/NetWorthCard';
import { useMemo, useState } from 'react';
import { ChevronRight, PiggyBank, TrendingUp, Home, RefreshCw } from 'lucide-react';
import type { AppState } from '@/types';
import { FIRST, eur0, fr } from '@/format';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import { gainThisMonth, settled } from '@/netWorthPeriod';
import { computePositions } from '@/positions';
import { stateDifferences, useRates } from '@/rates';
import FirstSteps, { onlyGuide } from '@/components/FirstSteps';
import { readyMonth, reportSeen, useAutomations, useStatements } from '@/automations';
import { computeTodos } from '@/todos';
import { savedInYear, wealthTotals } from '@/wealth';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import Repartition from '@/components/Repartition';
import Donut from '@/components/Donut';
import { countryItems, exposurePositions, outside, sectorItems } from '@/exposureLines';
import Projection from '@/components/Projection';
import ObjectiveCard from '@/components/ObjectiveCard';
import { useDaily } from '@/useDaily';
import MoveAlert from '@/components/MoveAlert';
import DashHero from '@/components/dashboard/DashHero';
import BriefCard from '@/components/dashboard/BriefCard';
import { DASH_FRAME, DashCard } from '@/components/dashboard/DashCard';
import DashboardBlocks, { useDashboardLayout } from '@/components/DashboardLayout';
import { realizedGains } from '@/realized';
import { getMonthData } from '@/budgetPlan';
import type { TabId, QuickAction } from '@/components/Sidebar';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (d: Date) => `${d.getDate() === 1 ? '1ᵉʳ' : d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
/** « 10 h 15 » today, « hier 18 h 05 », else the day. */
const quoteTime = (at: number) => {
  const d = new Date(at), now = new Date();
  const t = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  if (d.toDateString() === now.toDateString()) return t;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return d.toDateString() === y.toDateString() ? `hier ${t}` : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(...FIRST)} ${t}`;
};
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <DashCard className={className}>{children}</DashCard>;
}
function CardTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {sub && <p className="num text-[13px] text-ink-muted mt-0.5">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export default function Dashboard({ state, year, set, go, onAction }: {
  state: AppState;
  year: number;
  set: (fn: (p: AppState) => AppState) => void;
  go: (t: TabId) => void;
  onAction: (a: QuickAction) => void;
}) {
  const today = new Date();
  const totals = useMemo(() => wealthTotals(state, year), [state, year]);
  const snaps = useNetWorthSnapshots();
  const pf = usePortfolioSnapshots();
  const history = useMemo(() => settled(snaps, pf), [snaps, pf]);
  const earned = useMemo(() => gainThisMonth(state, pf, today, history.days[0]?.date), [state, pf, history]); // eslint-disable-line react-hooks/exhaustive-deps
  const rates = useRates();
  const ratesToReview = (rates.hasUpdate ? rates.changes.length || 1 : 0) || (stateDifferences(state, rates.applied).length ? 1 : 0);
  const auto = useAutomations(), statements = useStatements().files.length;
  const ready = auto.monthly ? readyMonth(snaps, today) : null, report = ready && !reportSeen(ready) ? ready : null;
  const todos = useMemo(() => computeTodos(state, { ratesToReview, statements, report }, today), [state, ratesToReview, statements, report]); // eslint-disable-line react-hooks/exhaustive-deps
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [layout, setLayout] = useDashboardLayout();
  const [editing, setEditing] = useState(false), [, again] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);

  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const stocksTotal = positions.reduce((s, p) => s + p.value, 0);
  // Sectors and countries: without gold and commodities, which have neither (like cash).
  const expo = useMemo(() => exposurePositions(positions, state.holdings), [positions, state.holdings]);
  const sectors = useMemo(() => sectorItems(expo.kept, state.holdings), [expo, state.holdings]);
  const countries = useMemo(() => countryItems(expo.kept, state.holdings), [expo, state.holdings]);
  const daily = useDaily(state);
  const top = [...positions].sort((a, b) => b.value - a.value).slice(0, 5);
  const envName = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '—';

  const patri = [
    { label: 'Immobilier net', value: totals.realEstateNet },
    { label: 'Investissements', value: totals.investmentsTotal },
    { label: 'Épargne disponible', value: totals.savingsTotal },
    { label: 'Épargne salariale', value: totals.employeeSavingsTotal },
    { label: 'Objets de valeur', value: totals.valuablesTotal },
  ].filter((i) => i.value > 0);


  const refresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    setMissing([]);
    try {
      const r = await refreshAllPrices(state, set);
      setMissing(r.missing);
      setRefreshMsg(r.ok + r.fail === 0 ? 'aucune ligne à actualiser' : r.fail ? `${r.ok} cours à jour, ` : `cours à jour (${quoteTime(Date.now())})`);
    } catch {
      setRefreshMsg('cours indisponibles pour l’instant');
    } finally {
      setRefreshing(false);
    }
  };
  const quotesAt = lastQuotesAt();

  const realized = realizedGains(state).total;
  const kpis = [
    { label: 'Épargne disponible', value: eur0(totals.savingsTotal), sub: totals.savingsTotal > 0 ? `≈\u00a0${eur0(totals.savingsInterest)} d’intérêts / an` : 'Aucun livret', tone: 'muted', go: 'savings' as TabId, icon: <PiggyBank size={15} />, ic: 'bg-[#eef0e3] text-accent-teal' },
    { label: 'Investissements', value: eur0(totals.investmentsTotal), sub: totals.stocksValue > 0 ? '' : 'Aucune ligne', chip: totals.stocksValue > 0 ? `${signed(totals.investPv)} (${totals.investPv >= 0 ? '+' : '−'}${fr(Math.abs(totals.investPvPct), 1)}\u00a0%)` : undefined,
      chipTitle: `Plus-value en cours : ce que valent tes lignes, moins ce que tu les as payées.${Math.abs(realized) >= 0.5 ? ` Résultat de tes ventes : ${signed(realized)}.` : ''}`, tone: totals.stocksValue > 0 ? (totals.investPv >= 0 ? 'gain' : 'loss') : 'muted', go: 'investments' as TabId, icon: <TrendingUp size={15} />, ic: 'bg-accent-blue/10 text-accent-blue' },
    totals.hasRental
      ? { label: 'Immobilier net', value: eur0(totals.realEstateNet), sub: `Cash-flow locatif ${signed(totals.rentalCashFlow)} / mois`, tone: totals.rentalCashFlow >= 0 ? 'gain' : 'loss', go: 'realestate' as TabId, icon: <Home size={15} />, ic: 'bg-bg-hover text-brand' }
      : { label: 'Immobilier net', value: eur0(totals.realEstateNet), sub: totals.ownCost > 0 ? `${eur0(totals.ownCost)} / mois de crédit et charges` : state.realEstateAssets.length ? 'Aucun coût mensuel' : 'Aucun bien', tone: 'muted', go: 'realestate' as TabId, icon: <Home size={15} />, ic: 'bg-bg-hover text-brand' },
  ];

  const earnedLabel = earned ? (earned.since.endsWith('-01') ? 'ce mois-ci' : `depuis le ${longDate(new Date(earned.since + 'T12:00:00')).replace(` ${today.getFullYear()}`, '')}`) : '';
  const tile = `${DASH_FRAME} px-4 py-3.5 sm:px-5 sm:py-4`;

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Vue d’ensemble</h1>
        <div className="flex flex-wrap items-center gap-2">
          {positions.length > 0 && (
            <span className="num inline-flex items-center gap-1.5 rounded-full border border-line bg-bg-card px-3 py-1.5 text-[13px] text-ink-muted">
              {refreshing ? 'mise à jour des cours…' : refreshMsg ?? (quotesAt ? `cours de ${quoteTime(quotesAt)}` : 'cours pas encore lus')}
              {missing.length > 0 && <MissingQuotes names={missing} />}
              {!refreshing && <> · <button onClick={() => void refresh()} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline" title={quotesAt ? `Dernière mise à jour : ${new Date(quotesAt).toLocaleString('fr-FR')}. Clique pour relire tous les cours.` : 'Lire tous les cours'}><RefreshCw size={12} /> actualiser</button></>}
            </span>
          )}
          {!onlyGuide(state) && <button onClick={() => setEditing((v) => !v)} aria-pressed={editing} className={editing ? 'btn-primary' : 'rounded-full border border-line bg-bg-card px-3 py-1.5 text-[13px] text-ink-muted hover:text-ink'} title="Choisir l’ordre des cartes, en masquer ou en ajouter (évolution détaillée, projection, secteurs…)">{editing ? 'Terminer' : 'Personnaliser'}</button>}
        </div>
      </div>

      <MoveAlert state={state} go={go} />
      <FirstSteps state={state} onAction={onAction} onHide={() => again((n) => n + 1)} />

      {!onlyGuide(state) && <>

      <DashHero netWorth={totals.netWorth} debt={totals.otherDebt} earned={earned ? { gain: earned.gain, label: earnedLabel } : null} posts={patri} snaps={history.days} carried={history.carried} />

      {/* Tuiles */}
      <div className="perso-2 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <button key={k.label} onClick={() => go(k.go)} className={`${tile} flex flex-col text-left transition hover:border-line-strong`}>
            <div className="flex items-center justify-between gap-2 text-[13px] text-ink-muted">
              <span className="flex min-w-0 items-center gap-2.5"><span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-lg ${k.ic}`}>{k.icon}</span><span className="truncate">{k.label}</span></span>
              <ChevronRight size={15} className="shrink-0 text-ink-faint" />
            </div>
            <div className="font-display num mt-2 text-[22px] font-semibold text-ink sm:text-[25px]">{k.value}</div>
            <div className={`num mt-1 flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] ${k.tone === 'gain' && !k.chip ? 'text-gain' : k.tone === 'loss' && !k.chip ? 'text-accent-red' : 'text-ink-muted'}`}>
              {k.chip && <span title={k.chipTitle} className={`whitespace-nowrap rounded-full px-2 py-px text-xs font-semibold ${k.tone === 'loss' ? 'bg-accent-red/10 text-accent-red' : 'bg-gain/10 text-gain'}`}>{k.chip}</span>}
              {k.sub && <span>{k.sub}</span>}
            </div>
          </button>
        ))}
        <ObjectiveCard className={tile} objective={state.objective} set={set}
          monthly={(getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s0, x) => s0 + (x.amount || 0), 0)}
          year={year} saved={savedInYear(state, year)}
          values={{ annee: savedInYear(state, year).total + (state.objective?.before?.year === year ? state.objective.before.amount : 0), epargne: totals.savingsTotal, 'epargne-placements': totals.savingsTotal + totals.investmentsTotal, patrimoine: totals.netWorth }} />
      </div>

      <BriefCard state={state} positions={positions} daily={daily} todos={todos} go={go} />

      {/* Cards in the order chosen by the user (Personnaliser), some maybe hidden */}
      <DashboardBlocks layout={layout} setLayout={setLayout} editing={editing} onEdit={() => setEditing(true)} onDone={() => setEditing(false)} blocks={[
        { id: 'evolution', label: 'Évolution détaillée', width: 'full' as const, node: <NetWorthCard state={state} snaps={history.all} netWorth={totals.netWorth} /> },
        { id: 'repartition', label: 'Répartition du patrimoine', width: 'full' as const, node: (
        <Card>
          <CardTitle title="Répartition du patrimoine" sub={`Sur ${eur0(Math.max(0, totals.netWorth))} · immobilier compté net du crédit`} />
          <div className="mt-3"><Donut items={patri} /></div>
        </Card>
        ) },
        { id: 'allocation', label: 'Répartition voulue', width: 'full' as const, node: (
        <Card>
          <AllocationCard state={state} set={set} />
        </Card>
        ) },
        { id: 'projection', label: 'Projection', width: 'full' as const, node: (
        <Card>
          <Projection state={state} set={set} />
        </Card>
        ) },
        ...(positions.length > 0 ? [{ id: 'expo', label: 'Secteurs · Pays', width: 'full' as const, node: (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr))]">
          <Card>
            <CardTitle title="Secteurs" sub={`Sur ${eur0(expo.total)} de titres (${outside(expo.apart)}) · ETF répartis selon leur indice`} />
            <div className="mt-3"><Donut items={sectors} total={expo.total} /></div>
          </Card>
          <Card>
            <CardTitle title="Pays" sub={`Sur ${eur0(expo.total)} de titres (${outside(expo.apart)}) · pays des sociétés`} />
            <div className="mt-3"><Repartition items={countries} total={expo.total} hint="Clique sur un pays pour voir tes lignes dedans." /></div>
          </Card>
        </div>
        ) }] : []),
        ...(top.length > 0 ? [{ id: 'top', label: 'Principales lignes', width: 'full' as const, node: (
        <Card>
          <CardTitle title="Principales lignes" right={<button onClick={() => go('investments')} className="text-[13px] font-semibold text-brand hover:underline">Voir les {positions.length} lignes ›</button>} />
          <div className="mt-2.5 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm num">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th className="py-2 font-normal">Valeur</th><th className="wide-cell py-2 font-normal">Compte</th>
                  <th className="py-2 text-right font-normal">Montant</th><th className="py-2 text-right font-normal">Poids</th><th className="py-2 text-right font-normal">+/-</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.envelopeId + p.ticker} className="border-b border-line">
                    <td className="max-w-0 w-[45%] truncate py-2.5 pr-3 font-medium text-ink">{p.name}</td>
                    <td className="wide-cell py-2.5 text-xs text-ink-muted">{envName(p.envelopeId)}</td>
                    <td className="py-2.5 text-right text-ink">{eur0(p.value)}</td>
                    <td className="py-2.5 text-right text-ink-muted">{fr(stocksTotal ? (p.value / stocksTotal) * 100 : 0, 1)}&nbsp;%</td>
                    <td className={`whitespace-nowrap py-2.5 pl-2 text-right font-semibold ${p.pnlPct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{p.pnlPct >= 0 ? '▲ +' : '▼ '}{fr(p.pnlPct, 2)}&nbsp;%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        ) }] : []),
      ]} />
      </>}
    </div>
  );
}
