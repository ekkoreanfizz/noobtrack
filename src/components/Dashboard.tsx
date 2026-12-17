import MissingQuotes from '@/components/MissingQuotes';
import AllocationCard from '@/components/AllocationCard';
import NetWorthCard from '@/components/NetWorthCard';
import { useMemo, useState } from 'react';
import { ChevronRight, AlertTriangle, Info } from 'lucide-react';
import type { AppState } from '@/types';
import { eur0, fr } from '@/format';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import { gainThisMonth } from '@/netWorthPeriod';
import { computePositions } from '@/positions';
import { stateDifferences, useRates } from '@/rates';
import FirstSteps from '@/components/FirstSteps';
import { computeTodos } from '@/todos';
import { savedInYear, wealthTotals } from '@/wealth';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import Repartition from '@/components/Repartition';
import Donut from '@/components/Donut';
import { countryItems, exposurePositions, outside, sectorItems } from '@/exposureLines';
import Projection from '@/components/Projection';
import ObjectiveCard from '@/components/ObjectiveCard';
import DayGain from '@/components/portfolio/DayGain';
import { dayGain } from '@/dayGain';
import { useDaily } from '@/useDaily';
import MoveAlert from '@/components/MoveAlert';
import MarketSummary from '@/components/market/MarketSummary';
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
  return d.toDateString() === y.toDateString() ? `hier ${t}` : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${t}`;
};
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-[22px] sm:py-[18px] ${className}`}>{children}</section>;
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
  const earned = useMemo(() => gainThisMonth(state, pf, today), [state, pf]); // eslint-disable-line react-hooks/exhaustive-deps
  const rates = useRates();
  const ratesToReview = (rates.hasUpdate ? rates.changes.length || 1 : 0) || (stateDifferences(state, rates.applied).length ? 1 : 0);
  const todos = useMemo(() => computeTodos(state, { ratesToReview }, today), [state, ratesToReview]); // eslint-disable-line react-hooks/exhaustive-deps
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [layout, setLayout] = useDashboardLayout();
  const [editing, setEditing] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const stocksTotal = positions.reduce((s, p) => s + p.value, 0);
  // Sectors and countries: without gold and commodities, which have neither (like cash).
  const expo = useMemo(() => exposurePositions(positions, state.holdings), [positions, state.holdings]);
  const sectors = useMemo(() => sectorItems(expo.kept, state.holdings), [expo, state.holdings]);
  const countries = useMemo(() => countryItems(expo.kept, state.holdings), [expo, state.holdings]);
  const daily = useDaily(state);
  const dayNow = useMemo(() => dayGain(positions, daily), [positions, daily]);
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
    { label: 'Épargne disponible', value: eur0(totals.savingsTotal), sub: totals.savingsTotal > 0 ? `≈\u00a0${eur0(totals.savingsInterest)} d’intérêts / an` : 'Aucun livret', tone: 'muted', go: 'savings' as TabId },
    { label: 'Investissements', value: eur0(totals.investmentsTotal), sub: totals.stocksValue > 0 ? `${totals.investPv >= 0 ? '▲' : '▼'} ${signed(totals.investPv)} · ${totals.investPv >= 0 ? '+' : ''}${fr(totals.investPvPct, 2)}\u00a0% sur les titres${Math.abs(realized) >= 0.5 ? ` · ${signed(realized)} réalisés` : ''}` : 'Aucune ligne', tone: totals.stocksValue > 0 ? (totals.investPv >= 0 ? 'gain' : 'loss') : 'muted', go: 'investments' as TabId },
    totals.hasRental
      ? { label: 'Immobilier net', value: eur0(totals.realEstateNet), sub: `Cash-flow locatif ${signed(totals.rentalCashFlow)} / mois`, tone: totals.rentalCashFlow >= 0 ? 'gain' : 'loss', go: 'realestate' as TabId }
      : { label: 'Immobilier net', value: eur0(totals.realEstateNet), sub: totals.ownCost > 0 ? `${eur0(totals.ownCost)} / mois de crédit et charges` : state.realEstateAssets.length ? 'Aucun coût mensuel' : 'Aucun bien', tone: 'muted', go: 'realestate' as TabId },
  ];

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Patrimoine net · {longDate(today)}</div>
          <h1 className="font-display num mt-1 text-[40px] sm:text-[44px] font-semibold leading-tight tracking-tight text-ink">{eur0(totals.netWorth)}</h1>
          <div className="num mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {earned && (
              <span title="Ce que tes placements ont rapporté (hausse ou baisse des cours, ventes, dividendes). L’argent que tu as versé n’est pas compté : ce n’est pas un gain.">
                <span className={`font-semibold ${earned.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{earned.gain >= 0 ? '▲' : '▼'} {signed(earned.gain)}</span>{' '}
                <span className="text-ink-muted">{earned.gain >= 0 ? 'gagnés' : 'perdus'} sur tes placements {earned.since.endsWith('-01') ? 'ce mois-ci' : `depuis le ${longDate(new Date(earned.since + 'T12:00:00')).replace(` ${today.getFullYear()}`, '')}`}, hors argent ajouté</span>
              </span>
            )}
            {positions.length > 0 && (
              <span className="text-[13px] text-ink-muted">
                {earned && <span aria-hidden="true">· </span>}
                {refreshing ? 'mise à jour des cours…' : refreshMsg ?? (quotesAt ? `cours de ${quoteTime(quotesAt)}` : 'cours pas encore lus')}
                {missing.length > 0 && <MissingQuotes names={missing} />}
                {!refreshing && <> · <button onClick={() => void refresh()} className="font-semibold text-brand hover:underline" title={quotesAt ? `Dernière mise à jour : ${new Date(quotesAt).toLocaleString('fr-FR')}. Clique pour relire tous les cours.` : 'Lire tous les cours'}>actualiser</button></>}
              </span>
            )}
          </div>
        </div>
        <button onClick={() => setEditing((v) => !v)} aria-pressed={editing} className={editing ? 'btn-primary' : 'text-[13px] text-ink-muted hover:text-ink hover:underline'} title="Choisir l’ordre des cartes et masquer celles qui ne te servent pas">{editing ? 'Terminer' : 'Personnaliser'}</button>
      </div>

      <MoveAlert state={state} go={go} />
      <FirstSteps state={state} onAction={onAction} />

      {/* Cartes */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <button key={k.label} onClick={() => go(k.go)} className="flex flex-col rounded-xl border border-line bg-bg-card px-3.5 py-3 sm:px-[18px] sm:py-4 text-left transition hover:border-line-strong">
            <div className="flex justify-between text-[13px] text-ink-muted"><span>{k.label}</span><ChevronRight size={15} /></div>
            <div className="font-display num mt-1 text-[19px] sm:text-[26px] font-semibold text-ink">{k.value}</div>
            <div className={`num mt-1 text-xs sm:text-[13px] ${k.tone === 'gain' ? 'text-gain' : k.tone === 'loss' ? 'text-accent-red' : 'text-ink-muted'}`}>{k.sub}</div>
            {k.go === 'investments' && <DayGain g={dayNow} className="mt-0.5 text-xs sm:text-[13px]" />}
          </button>
        ))}
        <ObjectiveCard objective={state.objective} set={set}
          monthly={(getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s0, x) => s0 + (x.amount || 0), 0)}
          year={year} saved={savedInYear(state, year)}
          values={{ annee: savedInYear(state, year).total + (state.objective?.before?.year === year ? state.objective.before.amount : 0), epargne: totals.savingsTotal, 'epargne-placements': totals.savingsTotal + totals.investmentsTotal, patrimoine: totals.netWorth }} />
      </div>

      {/* Cards in the order chosen by the user (Personnaliser), some maybe hidden */}
      <DashboardBlocks layout={layout} setLayout={setLayout} editing={editing} onEdit={() => setEditing(true)} onDone={() => setEditing(false)} blocks={[
        { id: 'marche', label: 'Le marché aujourd’hui', node: <MarketSummary state={state} go={go} /> },
        { id: 'evolution', label: 'Évolution du patrimoine', node: <NetWorthCard state={state} snaps={snaps} netWorth={totals.netWorth} /> },
        { id: 'todo', label: 'À faire · Répartition', node: (
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr))]">
        <Card>
          <CardTitle title="À faire" right={<span className="text-[13px] text-ink-muted">{todos.length ? `${todos.length} point${todos.length > 1 ? 's' : ''}` : 'rien d’urgent'}</span>} />
          {todos.length === 0 && <p className="mt-3 text-sm text-ink-muted">Tout est à jour.</p>}
          <div className="mt-2.5">
            {todos.map((t) => (
              <div key={t.id} className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-2.5 border-t border-line py-[11px]">
                <span aria-hidden="true" className={`grid h-[22px] w-[22px] place-items-center rounded-md ${t.kind === 'warn' ? 'bg-warn-bg text-accent-amber' : 'bg-bg-hover text-brand'}`}>
                  {t.kind === 'warn' ? <AlertTriangle size={12} /> : <Info size={12} />}
                </span>
                <div><div className="text-sm font-medium text-ink">{t.title}</div><div className="text-[13px] text-ink-muted">{t.detail}</div></div>
                <button onClick={() => go(t.go)} className="whitespace-nowrap pt-px text-[13px] font-semibold text-brand hover:underline">{t.cta}</button>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle title="Répartition du patrimoine" sub={`Sur ${eur0(Math.max(0, totals.netWorth))} · immobilier compté net du crédit`} />
          <div className="mt-3"><Donut items={patri} /></div>
        </Card>
      </div>
        ) },
        { id: 'allocation', label: 'Répartition voulue', node: (
        <Card>
          <AllocationCard state={state} set={set} />
        </Card>
        ) },
        { id: 'projection', label: 'Projection', node: (
        <Card>
          <Projection startDefault={totals.investmentsTotal + totals.savingsTotal}
            monthlyDefault={(getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0)} />
        </Card>
        ) },
        ...(positions.length > 0 ? [{ id: 'expo', label: 'Secteurs · Pays', node: (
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
        ...(top.length > 0 ? [{ id: 'top', label: 'Principales lignes', node: (
        <Card>
          <CardTitle title="Principales lignes" right={<button onClick={() => go('investments')} className="text-[13px] font-semibold text-brand hover:underline">Voir les {positions.length} lignes ›</button>} />
          <div className="mt-2.5 overflow-x-auto">
            <table className="w-full min-w-[540px] text-sm num">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th className="py-2 font-normal">Valeur</th><th className="py-2 font-normal">Compte</th>
                  <th className="py-2 text-right font-normal">Montant</th><th className="py-2 text-right font-normal">Poids</th><th className="py-2 text-right font-normal">+/-</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.envelopeId + p.ticker} className="border-b border-line">
                    <td className="max-w-0 w-[45%] truncate py-2.5 pr-3 font-medium text-ink">{p.name}</td>
                    <td className="py-2.5 text-xs text-ink-muted">{envName(p.envelopeId)}</td>
                    <td className="py-2.5 text-right text-ink">{eur0(p.value)}</td>
                    <td className="py-2.5 text-right text-ink-muted">{fr(stocksTotal ? (p.value / stocksTotal) * 100 : 0, 1)}&nbsp;%</td>
                    <td className={`py-2.5 text-right font-semibold ${p.pnlPct >= 0 ? 'text-gain' : 'text-accent-red'}`}>{p.pnlPct >= 0 ? '▲ +' : '▼ '}{fr(p.pnlPct, 2)}&nbsp;%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        ) }] : []),
      ]} />
    </div>
  );
}
