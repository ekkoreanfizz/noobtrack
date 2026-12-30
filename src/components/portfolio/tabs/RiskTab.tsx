import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { computePositions, type ComputedPosition } from '@/positions';
import { useDaily } from '@/useDaily';
import { keyOf } from '@/recap';
import { watchLineCloses } from '@/lineCloses';
import type { DailyCloses } from '@/dailyPerformance';
import { breakdown } from '@/exposure';
import { CRISES, crisisLosses, fallsOf, fetchCrises, isHedged, PROXY_NAMES, riskLines, symbolOf, type CrisisResults } from '@/portfolioRisk';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import TabBand, { BandBoxes, toneOf } from '@/components/portfolio/tabs/TabBand';
import { HeroBox } from '@/components/portfolio/InvestHero';
import WholeCrisis from '@/components/portfolio/tabs/WholeCrisis';
import FallChart from '@/components/portfolio/tabs/FallChart';
import { OverlapLine } from '@/components/portfolio/FundOverlap';
import Help from '@/components/analysis/Help';
import Retry from '@/components/Retry';
import { useRetry } from '@/useRetry';
import { eur0, fr, plural } from '@/format';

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
  const again = useRetry();
  useEffect(() => {
    if (!symbols) return;
    setCloses((c) => (c === 'panne' ? null : c));
    return watchLineCloses(symbols.split(','), null, '5y', { got: setCloses, failed: () => setCloses('panne') });
  }, [symbols, again]);
  const proxies = lines.map((l) => `${l.key}${l.proxy ?? ''}`).join(',');
  useEffect(() => {
    let live = true;
    setCrises((c) => (c === 'panne' ? null : c));
    fetchCrises(lines).then((r) => live && setCrises(r)).catch(() => live && setCrises('panne'));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbols, proxies, again]);
  const today = new Date().toISOString().slice(0, 10);
  const total = lines.reduce((s, l) => s + l.value, 0);
  const fall = useMemo(() => (closes && closes !== 'panne' ? fallsOf(lines, closes, today) : null), [lines, closes, today]);
  const losses = useMemo(() => (crises && crises !== 'panne' ? crisisLosses(lines, crises) : null), [lines, crises]);
  const dollar = breakdown(positions.filter((p) => !isHedged(p.name)), state.holdings, 'countries').find((c) => c.name === 'États-Unis');
  if (!lines.length) return <DashCard><p className="py-4 text-center text-[13.5px] text-ink-muted">Ajoute tes titres pour voir ce que tu risques.</p></DashCard>;

  const heavy = lines.slice(0, 6);
  // The worst one first: it is the figure of the band.
  const past = losses ? CRISES.map((c, i) => ({ ...c, ...losses[i] })).sort((x, y) => x.loss - y.loss) : [], worst = past[0];
  const used = [...new Set(lines.filter((l) => worst?.byIndex.includes(l.name)).map((l) => PROXY_NAMES[l.proxy ?? '']))].filter(Boolean);
  const loss = (v: number) => `${v < 0 ? '−' : '+'}${eur0(Math.abs(v))}`, share = (v: number) => `${v < 0 ? '−' : '+'}${fr(Math.abs(v), 0)}\u00a0%`;
  const down = (onBand: boolean) => <>L’historique des cours n’a pas pu être lu (connexion ou Yahoo Finance indisponible). <Retry onBand={onBand} /></>;
  return (
    <>
      <TabBand name="Et si une crise revenait ?" label={worst ? `Si ${worst.id} revenait, tu perdrais` : 'Et si une crise revenait ?'} value={worst ? loss(worst.loss) : '…'} tone={worst ? toneOf(worst.loss) : undefined}
        title={worst && `${worst.dates} : du plus haut au plus bas des actions mondiales`}
        note={worst ? `${share(worst.pct)} en ${worst.months} mois, sur ${eur0(worst.base)} de titres` : crises === 'panne' ? down(true) : 'Lecture des cours de ces années-là…'}
        foot={worst && <>
          {worst.byIndex.length > 0 && <>{plural(worst.byIndex.length, 'ligne')} pas encore cotée{worst.byIndex.length > 1 ? 's' : ''} en {worst.id} : un indice proche les remplace.<Help onBand text={`Remplacées par : ${used.join(', ')}.\n\n${worst.byIndex.join('\n')}`} /> </>}
          {worst.left.length > 0 && <>{plural(worst.left.length, 'ligne')} non comptée{worst.left.length > 1 ? 's' : ''} ({eur0(total - worst.base)}), faute de cours.<Help onBand text={worst.left.join('\n')} /> </>}
          La prochaine crise ne ressemblera pas forcément à celles-là.</>}>
        <BandBoxes>
          {past.slice(1).map((c) => <HeroBox key={c.id} label={`${c.id}, ${c.name}`} value={loss(c.loss)} tone={toneOf(c.loss)} title={`${c.dates} : du plus haut au plus bas des actions mondiales`}>{share(c.pct)} en {c.months} mois</HeroBox>)}
          {dollar && dollar.pct >= 1 && <HeroBox label={`Si le dollar baisse de 10\u00a0%`} value={loss(dollar.value * -0.1)} tone="down" title="La part de tes titres placée dans des entreprises américaines, fonds compris. Leur valeur en euros baisse quand le dollar baisse. Les fonds protégés contre le change (« Hedged ») ne sont pas comptés.">{eur0(dollar.value)} dans des entreprises américaines</HeroBox>}
        </BandBoxes>
      </TabBand>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <DashCard label="Jusqu’où tes placements sont descendus">
          <DashTitle title="Jusqu’où tes placements sont descendus" right={<span className={quiet}>tes lignes d’aujourd’hui{fall ? `, depuis ${new Date(`${fall.from}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : ''}</span>} />
          {fall ? <>
            <FallChart fall={fall} />
            <p className={quiet}>0{'\u00a0'}% = au plus haut. Calculé comme si tu avais toujours eu tes lignes d’aujourd’hui, sans les dividendes.{fall.left.length > 0 && ` Sans ${plural(fall.left.length, 'ligne')} (${fr((1 - fall.covered) * 100, 0)}\u00a0% de tes titres), faute d’historique.`}{fall.left.length > 0 && <Help text={fall.left.join('\n')} />}</p>
          </> : <p className="mt-3 text-[13px] text-ink-muted">{closes === 'panne' ? down(false) : (closes || !symbols) && !waits ? 'Pas assez d’historique de cours pour ces lignes.' : 'Lecture de 5 ans de cours…'}</p>}
        </DashCard>
        <DashCard label="Ce qui pèse le plus">
          <DashTitle title="Ce qui pèse le plus" right={<span className={quiet}>clique pour ouvrir la fiche</span>} />
          <ul className="num mb-2 mt-2">
            {heavy.map((l) => { const pct = (l.value / total) * 100, alone = !l.fund && pct >= 10, p = positions.find((x) => x.ticker.toUpperCase() === l.key)!; return (
              <li key={l.key}><button type="button" onClick={() => onOpenLine(p)} className="block w-full rounded-lg px-1.5 py-1.5 text-left hover:bg-bg-hover">
                <span className="flex items-center justify-between gap-2 text-[13.5px] text-ink"><span className="min-w-0 truncate">{l.name}{l.fund && <span className="text-ink-muted"> · fonds</span>}{alone && <span className="ml-2 rounded-full bg-warn-bg px-2 py-0.5 text-[11.5px] font-medium text-accent-amber" title="Plus de 10 % de tes titres sur une seule entreprise : si elle va mal, ça se voit tout de suite">une seule entreprise</span>}</span><b className="font-medium">{fr(pct, 0)}{'\u00a0'}%</b></span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-line-soft"><span className={`block h-full rounded-full ${alone ? 'bg-accent-amber' : 'bg-brand'}`} style={{ width: `${pct}%` }} /></span>
              </button></li>); })}
          </ul>
          <OverlapLine positions={positions} holdings={state.holdings} />
        </DashCard>
      </div>
      {losses && losses.some((l) => l.base > 0) && <WholeCrisis state={state} losses={losses} />}
    </>
  );
}
