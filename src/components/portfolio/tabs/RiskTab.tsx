import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { useDaily } from '@/useDaily';
import { keyOf } from '@/recap';
import { fetchLineCloses } from '@/lineCloses';
import type { DailyCloses } from '@/dailyPerformance';
import { breakdown } from '@/exposure';
import { CRISES, crisisLosses, fallsOf, fetchCrises, PROXY_NAMES, riskLines, symbolOf, type CrisisResults } from '@/portfolioRisk';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import FallChart from '@/components/portfolio/tabs/FallChart';
import FundOverlap, { overlapOf } from '@/components/portfolio/FundOverlap';
import { eur0, fr } from '@/format';

const names = (l: string[]) => (l.length > 3 ? `${l.slice(0, 3).join(', ')} et ${l.length - 3} autres` : l.join(', '));
const quiet = 'text-[12.5px] text-ink-muted';

/** Investissements › Mon risque: how far today's lines fell in 5 years, what three past crises would cost, what weighs the most. */
export default function RiskTab({ state, onOpenLine }: { state: AppState; onOpenLine: (p: ComputedPosition) => void }) {
  const positions = useMemo(() => computePositions(state), [state]);
  const daily = useDaily(state);
  // A line known by its ISIN needs the symbol found with the day's quotes.
  const waits = !daily && positions.some((p) => symbolOf(p) === null);
  const lines = useMemo(() => riskLines(positions, state.holdings, (p) => symbolOf(p, { symbol: daily?.get(keyOf(p))?.symbol ?? undefined })), [positions, state.holdings, daily]);
  const symbols = [...new Set(lines.flatMap((l) => (l.symbol ? [l.symbol.toUpperCase()] : [])))].sort().join(',');
  const [closes, setCloses] = useState<Map<string, DailyCloses> | 'panne' | null>(null);
  const [crises, setCrises] = useState<CrisisResults | 'panne' | null>(null);
  useEffect(() => {
    if (!symbols) return;
    let live = true;
    fetchLineCloses(symbols.split(','), null, '5y').then((c) => live && setCloses(c)).catch(() => live && setCloses('panne'));
    return () => { live = false; };
  }, [symbols]);
  const proxies = lines.map((l) => `${l.key}${l.proxy ?? ''}`).join(',');
  useEffect(() => {
    let live = true;
    fetchCrises(lines).then((r) => live && setCrises(r)).catch(() => live && setCrises('panne'));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbols, proxies]);
  const today = new Date().toISOString().slice(0, 10);
  const total = lines.reduce((s, l) => s + l.value, 0);
  const fall = useMemo(() => (closes && closes !== 'panne' ? fallsOf(lines, closes, today) : null), [lines, closes, today]);
  const losses = useMemo(() => (crises && crises !== 'panne' ? crisisLosses(lines, crises) : null), [lines, crises]);
  const dollar = breakdown(positions, state.holdings, 'countries').find((c) => c.name === 'États-Unis');
  if (!lines.length) return <DashCard><p className="py-4 text-center text-[13.5px] text-ink-muted">Ajoute tes titres pour voir ce que tu risques.</p></DashCard>;

  const heavy = lines.slice(0, 6), byIndex = [...new Set(losses?.flatMap((l) => l.byIndex) ?? [])], left = [...new Set(losses?.flatMap((l) => l.left) ?? [])];
  const used = [...new Set(lines.filter((l) => byIndex.includes(l.name)).map((l) => PROXY_NAMES[l.proxy ?? '']))].filter(Boolean);
  const down = 'L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible). Réessaie plus tard.';
  return (
    <>
      <DashCard label="Jusqu’où tes placements sont descendus">
        <DashTitle title="Jusqu’où tes placements sont descendus" right={<span className={quiet}>tes lignes d’aujourd’hui{fall ? `, depuis ${new Date(`${fall.from}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : ''}</span>} />
        {fall ? <>
          <FallChart fall={fall} />
          <p className={quiet}>0{'\u00a0'}% = au plus haut. Calculé comme si tu avais toujours eu tes lignes d’aujourd’hui, sans les dividendes.{fall.left.length > 0 && ` Sans ${names(fall.left)} (${fr((1 - fall.covered) * 100, 0)}\u00a0% de tes titres) : pas assez d’historique.`}</p>
        </> : <p className="mt-3 text-[13px] text-ink-muted">{closes === 'panne' ? down : (closes || !symbols) && !waits ? 'Pas assez d’historique de cours pour ces lignes.' : 'Lecture de 5 ans de cours…'}</p>}
      </DashCard>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <DashCard label="Et si une crise revenait ?">
          <DashTitle title="Et si une crise revenait ?" right={<span className={`num ${quiet}`}>sur {eur0(total)} de titres</span>} />
          {losses ? <>
            <table className="num mt-2 w-full text-[14px]">
              <thead><tr className="text-left text-[12.5px] text-ink-muted"><th className="py-1.5 font-normal">Crise</th><th className="py-1.5 text-right font-normal">Durée</th><th className="py-1.5 text-right font-normal">Tu perdrais</th></tr></thead>
              <tbody>{CRISES.map((c, i) => { const l = losses[i]; return (
                <tr key={c.id} className="border-t border-line-soft" title={`${c.dates} : du plus haut au plus bas des actions mondiales`}>
                  <td className="py-2.5 text-ink"><b className="font-semibold">{c.id}</b> <span className="text-[13px] text-ink-muted">{c.name}</span></td>
                  <td className="py-2.5 text-right text-ink">{c.months} mois</td>
                  <td className={`py-2.5 text-right font-semibold ${l.loss < 0 ? 'text-accent-red' : 'text-gain'}`}>{l.loss < 0 ? '−' : '+'}{eur0(Math.abs(l.loss))} <span className="text-[12.5px] font-normal text-ink-muted">{l.loss < 0 ? '−' : '+'}{fr(Math.abs(l.pct), 0)}{'\u00a0'}%</span></td>
                </tr>); })}</tbody>
            </table>
            <p className={`mt-1 border-t border-line-soft pt-2.5 ${quiet}`}>
              {byIndex.length > 0 && <>Pas encore cotés à l’époque, remplacés par un indice ({used.join(', ')}) : {names(byIndex)}. </>}
              {left.length > 0 && <>Non comptés, faute de cours : {names(left)}. </>}
              La prochaine crise ne ressemblera pas forcément à celles-là.</p>
          </> : <p className="mt-3 text-[13px] text-ink-muted">{crises === 'panne' ? down : 'Lecture des cours de ces années-là…'}</p>}
        </DashCard>
        <DashCard label="Ce qui pèse le plus">
          <DashTitle title="Ce qui pèse le plus" right={<span className={quiet}>clique pour ouvrir la fiche</span>} />
          <ul className="num mt-1.5">
            {heavy.map((l) => { const pct = (l.value / total) * 100, alone = !l.fund && pct >= 10, p = positions.find((x) => x.ticker.toUpperCase() === l.key)!; return (
              <li key={l.key}><button type="button" onClick={() => onOpenLine(p)} className="block w-full rounded-lg px-1.5 py-1.5 text-left hover:bg-bg-hover">
                <span className="flex items-center justify-between gap-2 text-[13.5px] text-ink"><span className="min-w-0 truncate">{l.name}{l.fund && <span className="text-ink-muted"> · fonds</span>}{alone && <span className="ml-2 rounded-full bg-warn-bg px-2 py-0.5 text-[11.5px] font-semibold text-accent-amber" title="Plus de 10 % de tes titres sur une seule entreprise : si elle va mal, ça se voit tout de suite">une seule entreprise</span>}</span><b className="font-semibold">{fr(pct, 0)}{'\u00a0'}%</b></span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-line-soft"><span className={`block h-full rounded-full ${alone ? 'bg-accent-amber' : 'bg-brand'}`} style={{ width: `${pct}%` }} /></span>
              </button></li>); })}
          </ul>
          {dollar && dollar.pct >= 1 && <div className="num mt-2 flex flex-wrap justify-between gap-2 border-t border-line-soft pt-2.5 text-[13.5px] text-ink" title="La part de tes titres placée dans des entreprises américaines, fonds compris. Leur valeur en euros baisse quand le dollar baisse.">
            <span>Entreprises en dollars : <b className="font-semibold">{fr(dollar.pct, 0)}{'\u00a0'}%</b></span><span>si le dollar baisse de 10{'\u00a0'}% : <b className="font-semibold text-accent-red">−{eur0(dollar.value * 0.1)}</b></span></div>}
        </DashCard>
      </div>
      {overlapOf(positions, state.holdings).same.length >= 2 && <DashCard label="ETF qui se recoupent"><FundOverlap positions={positions} holdings={state.holdings} /></DashCard>}
    </>
  );
}
