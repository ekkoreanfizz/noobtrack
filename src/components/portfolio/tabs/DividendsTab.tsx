import OldCloses from '@/components/OldCloses';
import type { ClosesInfo } from '@/lineCloses';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { lineDividends, watchDividendHistory, type DivResults } from '@/dividendStats';
import { DividendsCard, DividendsFinder, useFoundDividends, type DividendTarget } from '@/components/Dividends';
import UpcomingDividends from '@/components/portfolio/UpcomingDividends';
import DividendProjection from '@/components/portfolio/DividendProjection';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { chartTip } from '@/components/ChartTip';
import TipLines, { byLabel, type TipLine } from '@/components/TipLines';
import InPlace from '@/components/InPlace';
import Retry from '@/components/Retry';
import { useRetry } from '@/useRetry';
import { eur0, fr } from '@/format';

const pct = (v: number | null) => (v === null ? '—' : `${fr(v, 1)}\u00a0%`);

/** Investissements › Dividendes: the next 12 months, what was received year by year, what each title pays, and the projection. */
export default function DividendsTab({ state, set, onOpenLine, onAdd }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; onOpenLine: (p: ComputedPosition) => void; onAdd: (t: DividendTarget) => void }) {
  const [results, setResults] = useState<DivResults | 'panne' | null>(null), [info, setInfo] = useState<ClosesInfo | null>(null);
  const [list, setList] = useState(false), [finder, setFinder] = useState(false), hide = useCallback(() => setList(false), []);
  const { found, status, search } = useFoundDividends(state);
  const again = useRetry();
  useEffect(() => {
    setResults((r) => (r === 'panne' ? null : r));
    return watchDividendHistory(state, { got: (r, i) => { setResults(r); setInfo(i); }, failed: () => setResults('panne') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.brokerOrders.length, again]);
  const lines = useMemo(() => (results && results !== 'panne' ? lineDividends(state, results).map((l) => ({ ...l, year: l.perShare12 * l.qty })).filter((l) => l.year > 0).sort((a, b) => b.year - a.year) : null), [state, results]);
  const envOf = (id: string) => state.brokerEnvelopes.find((e) => e.id === id);
  const fxOf = (id: string) => { const e = envOf(id); return e?.currency === 'USD' && e.fxRate ? e.fxRate : 1; };
  const received = state.dividends ?? [];
  const total = received.reduce((s, d) => s + d.amount / fxOf(d.envelopeId), 0);
  const now = new Date().getFullYear(), first = received.reduce((m, d) => Math.min(m, Number(d.date.slice(0, 4))), now);
  const years = Array.from({ length: Math.min(now - first + 1, 8) }, (_, i, y = now - Math.min(now - first, 7) + i) => {
    const from = byLabel(received.filter((d) => d.date.startsWith(String(y))).map((d) => ({ label: d.name, value: d.amount / fxOf(d.envelopeId) })));
    return { year: String(y), from, eur: from.reduce((s, l) => s + l.value, 0) };
  });
  const twice = new Set(lines?.filter((l, i) => lines.findIndex((x) => x.ticker === l.ticker) !== i).map((l) => l.ticker));
  const open = (key: string) => { const p = computePositions(state).find((x) => `${x.envelopeId}|${x.ticker}` === key); if (p) onOpenLine(p); };
  const seeAll = <button type="button" onClick={() => setList((v) => !v)} aria-expanded={list} className="text-[13px] font-medium text-brand hover:underline">Voir, chercher ou ajouter ›</button>;
  // A chart from two years on: before, one line says it all.
  const chart = total > 0 && years.length > 1;
  if (!state.brokerEnvelopes.length) return <DashCard><p className="py-4 text-center text-[13.5px] text-ink-muted">Les dividendes concernent les PEA et les comptes-titres : une assurance vie ou un PER les réinvestit tout seul.</p></DashCard>;
  return (
    <>
      {!!found?.length && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-bg-hover px-4 py-3 text-[13.5px] text-ink">
          <span><strong className="font-medium">{found.length} dividende{found.length > 1 ? 's' : ''} trouvé{found.length > 1 ? 's' : ''}</strong> depuis tes achats, à vérifier avant de les ajouter.</span>
          <button type="button" onClick={() => setFinder(true)} className="font-medium text-brand hover:underline">Vérifier ›</button>
        </div>)}
      <DividendsFinder open={finder} onClose={() => setFinder(false)} found={found} status={status} search={() => void search(true)} envOf={envOf} set={set} />
      {info?.old && <OldCloses info={info} what="Dividendes" className="text-[12.5px] text-ink-muted" />}
      <UpcomingDividends state={state} />
      {!chart && (
        <DashCard label="Déjà reçus">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-[15px] font-semibold text-ink">Déjà reçus</h2>
            {total > 0 ? <span className="num text-[13.5px] text-ink-muted"><b className="text-[15px] font-medium text-gain">{eur0(total)}</b> en {now}</span>
              : <span className="text-[13px] text-ink-muted">Aucun dividende noté pour l’instant. L’appli peut retrouver ceux que tu as reçus.</span>}
            <span className="ml-auto">{seeAll}</span>
          </div>
        </DashCard>
      )}
      <div className={chart ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]' : ''}>
        {chart && <DashCard label="Déjà reçus">
          <DashTitle title="Déjà reçus" right={<span className="num text-[15px] font-medium text-gain">{eur0(total)}</span>} />
            <div className="num mt-3 h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={years} margin={{ top: 22, right: 4, left: 4, bottom: 0 }}>
                  <XAxis dataKey="year" tick={{ fill: 'rgb(var(--ink-muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.4)' }} content={chartTip({ value: (v) => eur0(v), name: () => 'Reçu', total: (r) => <TipLines lines={r.from as TipLine[]} /> })} />
                  <Bar dataKey="eur" fill="rgb(var(--accent-teal))" radius={[6, 6, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                    <LabelList dataKey="eur" position="top" formatter={(v) => (typeof v === 'number' && v ? eur0(v) : '')} style={{ fill: 'rgb(var(--ink))', fontSize: 13, fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          <div className="mt-auto pt-3">{seeAll}</div>
        </DashCard>}
        <DashCard label="Ce que verse chaque titre">
          <DashTitle title="Ce que verse chaque titre" right={<span className="text-[12.5px] text-ink-muted">sur 12 mois</span>} />
          {!lines ? <p className="mt-3 text-[13px] text-ink-muted">{results === 'panne' ? <>L’historique des dividendes n’a pas pu être lu (connexion ou Yahoo Finance indisponible). <Retry /></> : 'Lecture de l’historique des dividendes…'}</p>
            : !lines.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucune de ces lignes n’a versé de dividende ces 12 derniers mois.</p> : (
              <table className="num mt-2 w-full text-[13.5px]">
                <thead><tr className="text-left text-[12.5px] text-ink-muted"><th className="py-1.5 font-normal">Titre</th><th className="py-1.5 text-right font-normal">Par an</th><th className="py-1.5 text-right font-normal">Sur le cours du jour</th><th className="py-1.5 text-right font-normal" title="Le dividende d’un an par rapport au prix que tu as payé">Sur ton prix d’achat</th></tr></thead>
                <tbody>{lines.map((l) => (
                  <tr key={l.key} onClick={() => open(l.key)} className="cursor-pointer border-t border-line-soft text-ink hover:bg-bg-hover">
                    <td className="py-2"><button type="button" className="text-left font-medium hover:underline">{l.name}</button>{twice.has(l.ticker) && <span className="text-[12px] text-ink-muted"> · {envOf(l.envelopeId)?.name}</span>}</td>
                    <td className="py-2 text-right font-medium">{eur0(l.year)}</td><td className="py-2 text-right">{pct(l.yieldPct)}</td><td className="py-2 text-right">{pct(l.yocPct)}</td>
                  </tr>))}</tbody>
              </table>)}
        </DashCard>
      </div>
      {list && <InPlace label="Dividendes reçus" onClose={hide}>
        <DividendsCard state={state} dividends={received} envOf={envOf} set={set} onAdd={() => onAdd({ envelopeId: '', ticker: '', name: '' })} />
      </InPlace>}
      <DividendProjection state={state} />
    </>
  );
}
