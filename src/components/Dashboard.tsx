import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ChevronRight, AlertTriangle, Info, RefreshCw } from 'lucide-react';
import type { AppState } from '@/types';
import { eur0, fr } from '@/format';
import { useChartColors } from '@/theme';
import { useNetWorthSnapshots } from '@/localSnapshots';
import { computePositions } from '@/positions';
import { breakdown, UNKNOWN } from '@/exposure';
import { plannedSavings } from '@/budgetPlan';
import { stateDifferences, useRates } from '@/rates';
import FirstSteps from '@/components/FirstSteps';
import { computeTodos } from '@/todos';
import { changeThisMonth, wealthTotals } from '@/wealth';
import { lastQuotesAt, refreshAllPrices } from '@/quotes';
import Repartition, { topItems } from '@/components/Repartition';
import Donut from '@/components/Donut';
import Projection from '@/components/Projection';
import { getMonthData } from '@/budgetPlan';
import type { TabId, QuickAction } from '@/components/Sidebar';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (d: Date) => `${d.getDate() === 1 ? '1ᵉʳ' : d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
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
  const cc = useChartColors();
  const today = new Date();
  const totals = useMemo(() => wealthTotals(state, year), [state, year]);
  const snaps = useNetWorthSnapshots();
  const change = changeThisMonth(snaps, totals.netWorth, today);
  const plan = useMemo(() => plannedSavings(state, year), [state, year]);
  const rates = useRates();
  const ratesToReview = (rates.hasUpdate ? rates.changes.length || 1 : 0) || (stateDifferences(state, rates.applied).length ? 1 : 0);
  const todos = useMemo(() => computeTodos(state, { ratesToReview }, today), [state, ratesToReview]); // eslint-disable-line react-hooks/exhaustive-deps
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const stocksTotal = positions.reduce((s, p) => s + p.value, 0);
  const sectors = useMemo(() => topItems(breakdown(positions, state.holdings, 'sectors').map((s) => ({ label: s.name, value: s.value, muted: s.name === UNKNOWN }))), [positions, state.holdings]);
  const countries = useMemo(() => topItems(breakdown(positions, state.holdings, 'countries').map((s) => ({ label: s.name, value: s.value, muted: s.name === UNKNOWN }))), [positions, state.holdings]);
  const top = [...positions].sort((a, b) => b.value - a.value).slice(0, 5);
  const envName = (id: string) => state.brokerEnvelopes.find((e) => e.id === id)?.name ?? '—';

  const patri = [
    { label: 'Immobilier net', value: totals.realEstateNet },
    { label: 'Investissements', value: totals.investmentsTotal },
    { label: 'Épargne disponible', value: totals.savingsTotal },
    { label: 'Épargne salariale', value: totals.employeeSavingsTotal },
  ].filter((i) => i.value > 0);

  const goal = plan.year > 0 ? plan.year : state.savingsGoal;
  const fromBudget = plan.year > 0;
  const gap = totals.ytdContribution - (fromBudget ? plan.toDate : goal);

  const refresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const r = await refreshAllPrices(state, set);
      setRefreshMsg(r.ok + r.fail === 0 ? 'Aucune ligne à actualiser' : r.fail ? `${r.ok} cours à jour, ${r.fail} introuvable${r.fail > 1 ? 's' : ''}` : `${r.ok} cours à jour`);
    } catch {
      setRefreshMsg('Cours indisponibles pour l’instant');
    } finally {
      setRefreshing(false);
    }
  };
  const quotesAt = lastQuotesAt();

  const nw = snaps.map((s) => ({ date: s.date, value: s.total }));
  const kpis = [
    { label: 'Épargne disponible', value: eur0(totals.savingsTotal), sub: totals.savingsTotal > 0 ? `≈\u00a0${eur0(totals.savingsInterest)} d’intérêts / an` : 'Aucun livret', tone: 'muted', go: 'savings' as TabId },
    { label: 'Investissements', value: eur0(totals.investmentsTotal), sub: totals.stocksValue > 0 ? `${totals.investPv >= 0 ? '▲' : '▼'} ${signed(totals.investPv)} · ${totals.investPv >= 0 ? '+' : ''}${fr(totals.investPvPct, 2)}\u00a0%` : 'Aucune ligne', tone: totals.stocksValue > 0 ? (totals.investPv >= 0 ? 'gain' : 'loss') : 'muted', go: 'investments' as TabId },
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
          {change && (
            <div className="num mt-0.5 text-sm">
              <span className={`font-semibold ${change.delta >= 0 ? 'text-gain' : 'text-accent-red'}`}>{change.delta >= 0 ? '▲' : '▼'} {signed(change.delta)}</span>{' '}
              <span className="text-ink-muted">depuis le {longDate(new Date(change.since + 'T12:00:00')).replace(` ${today.getFullYear()}`, '')}</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {refreshMsg && <span className="text-xs text-ink-muted">{refreshMsg}</span>}
          <button onClick={() => void refresh()} disabled={refreshing || positions.length === 0} className="btn border border-line bg-bg-card text-ink font-medium hover:bg-bg-hover" title={quotesAt ? `Dernière mise à jour : ${new Date(quotesAt).toLocaleString('fr-FR')}` : undefined}>
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Actualiser les cours
          </button>
          <button onClick={() => onAction('order')} className="btn-primary">+ Nouvel ordre</button>
        </div>
      </div>

      <FirstSteps state={state} onAction={onAction} />

      {/* Cartes */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <button key={k.label} onClick={() => go(k.go)} className="flex flex-col rounded-xl border border-line bg-bg-card px-3.5 py-3 sm:px-[18px] sm:py-4 text-left transition hover:border-line-strong">
            <div className="flex justify-between text-[13px] text-ink-muted"><span>{k.label}</span><ChevronRight size={15} /></div>
            <div className="font-display num mt-1 text-[19px] sm:text-[26px] font-semibold text-ink">{k.value}</div>
            <div className={`num mt-1 text-xs sm:text-[13px] ${k.tone === 'gain' ? 'text-gain' : k.tone === 'loss' ? 'text-accent-red' : 'text-ink-muted'}`}>{k.sub}</div>
          </button>
        ))}
        <button onClick={() => go('budget')} className="flex flex-col rounded-xl border border-line bg-bg-card px-3.5 py-3 sm:px-[18px] sm:py-4 text-left transition hover:border-line-strong">
          <div className="flex justify-between text-[13px] text-ink-muted"><span>Épargne versée en {year}</span><ChevronRight size={15} /></div>
          <div className="font-display num mt-1 text-[19px] sm:text-[26px] font-semibold text-ink">{eur0(totals.ytdContribution)}</div>
          {goal > 0 ? (
            <>
              <div className={`num mt-1 text-[13px] ${gap >= 0 ? 'text-gain' : 'text-accent-red'}`}>
                {gap >= 0 ? `▲ ${eur0(gap)} d’avance` : `▼ ${eur0(-gap)} de retard`} {fromBudget ? 'sur le budget' : 'sur l’objectif'}
              </div>
              <div className="relative mt-2.5 h-1.5 overflow-hidden rounded bg-line-soft">
                <div className="absolute inset-y-0 left-0 bg-brand" style={{ width: `${Math.min(100, (totals.ytdContribution / goal) * 100)}%` }} />
              </div>
              <div className="num mt-1.5 text-xs text-ink-muted">{fromBudget ? `Prévu au budget : ${eur0(goal)} sur l’année` : `Objectif : ${eur0(goal)}`}</div>
            </>
          ) : (
            <div className="mt-1 text-[13px] text-ink-muted">Prévois ton épargne dans le Budget pour suivre ton rythme.</div>
          )}
        </button>
      </div>

      {/* À faire + patrimoine */}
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
        <Card className="col-span-full">
          <Projection startDefault={totals.investmentsTotal + totals.savingsTotal}
            monthlyDefault={(getMonthData(state, new Date().getMonth()).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0)} />
        </Card>
      </div>

      {/* Secteurs / pays */}
      {positions.length > 0 && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr))]">
          <Card>
            <CardTitle title="Secteurs" sub={`Sur ${eur0(stocksTotal)} de titres (hors liquidités) · ETF répartis selon leur indice`} />
            <div className="mt-3"><Donut items={sectors} total={stocksTotal} /></div>
          </Card>
          <Card>
            <CardTitle title="Pays" sub={`Sur ${eur0(stocksTotal)} de titres (hors liquidités) · pays des sociétés`} />
            <div className="mt-3"><Repartition items={countries} total={stocksTotal} /></div>
          </Card>
        </div>
      )}

      {/* Principales lignes */}
      {top.length > 0 && (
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
      )}

      {/* Évolution */}
      <Card>
        <CardTitle title="Évolution du patrimoine" sub={nw.length >= 7 ? `Depuis le ${longDate(new Date(nw[0].date + 'T12:00:00'))}` : 'La courbe apparaîtra après quelques jours d’utilisation (un relevé par jour d’ouverture de l’appli).'} />
        {nw.length >= 7 && (
          <div className="mt-3 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={nw} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={cc.brand} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={cc.brand} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={cc.grid} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={(d: string) => d.slice(8, 10) + '/' + d.slice(5, 7)} minTickGap={40} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: cc.muted, fontSize: 11 }} tickFormatter={(v: number) => `${fr(v / 1000, 0)}\u00a0k€`} domain={['auto', 'auto']} width={56} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: cc.tooltipBg, border: `1px solid ${cc.tooltipBorder}`, borderRadius: 8, fontSize: 12, color: cc.text }} formatter={(v) => [eur0(Number(v)), 'Patrimoine net']} labelFormatter={(d) => String(d).split('-').reverse().join('/')} />
                <Area type="monotone" dataKey="value" stroke={cc.brand} strokeWidth={2} fill="url(#nwFill)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
