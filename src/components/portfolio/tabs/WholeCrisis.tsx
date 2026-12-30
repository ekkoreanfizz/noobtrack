import { useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { wealthTotals } from '@/wealth';
import { CRISES, wealthCrisis, type CrisisLoss } from '@/portfolioRisk';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import Help from '@/components/analysis/Help';
import { eur0, fr } from '@/format';

const HOMES: Record<string, string> = {
  '2008': 'le prix des logements anciens en France a baissé de 9,3\u00a0% en un an, au printemps 2009 (Insee). Ton crédit, lui, ne baisse pas',
  '2020': 'le prix des logements anciens en France n’a pas baissé pendant cette crise (Insee)',
  '2022': 'le prix des logements anciens en France montait encore en 2022 (Insee). Il a baissé après, de 4\u00a0% en 2023',
};
const minus = (n: number) => `−${eur0(Math.abs(n))}`;

/** Bottom of « Mon risque »: what a past crisis would leave of the whole wealth, and how long the world's shares took to come back. */
export default function WholeCrisis({ state, losses }: { state: AppState; losses: CrisisLoss[] }) {
  const [id, setId] = useState(CRISES[0].id);
  const w = useMemo(() => wealthTotals(state), [state]);
  const c = CRISES.find((x) => x.id === id)!, r = wealthCrisis(w, losses.find((l) => l.id === id)!);
  const widest = Math.max(1, ...r.parts.map((p) => p.now));
  const help = [
    'Placements : le calcul du cadre brun, avec les vrais cours de l’époque.',
    ...(w.realEstateGross > 0 ? [`Immobilier : ${HOMES[id]}.`] : []),
    'Livrets : ils ne bougent pas.',
    ...(r.parts.some((p) => p.change === null) ? ['« Pas calculé » : compté à sa valeur d’aujourd’hui.'] : []),
  ].join('\n\n');
  return (
    <DashCard label="Et ton patrimoine entier ?">
      <DashTitle title={<>Et ton patrimoine entier ?<Help text={help} /></>} right={
        <span role="radiogroup" aria-label="Crise" className="flex shrink-0 rounded-full bg-bg-hover p-[3px]">
          {CRISES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === id} onClick={() => setId(x.id)}
            className={`rounded-full px-3 py-1 text-[12.5px] ${x.id === id ? 'bg-brand font-medium text-on-brand' : 'text-ink-muted hover:text-ink'}`}>{x.id}, {x.name}</button>)}
        </span>} />
      <div className="num mt-2 grid items-center gap-x-12 gap-y-4 pb-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div>
          <div className="text-[13px] text-ink-muted">Si {c.id} revenait, il te resterait</div>
          <div className="font-display text-[34px] font-semibold leading-tight text-ink">{eur0(r.after)}</div>
          <div className="text-[13.5px] text-accent-red">{r.change < -0.5 ? minus(r.change) : 'Aucune perte'}{r.pct !== null && r.change < -0.5 && ` (−${fr(Math.abs(r.pct), 0)}\u00a0%)`}</div>
          <p className="mt-4 text-[13.5px] text-ink">Après {c.id}, la Bourse mondiale a mis <b className="font-semibold">{c.back}</b> à retrouver son niveau.
            <span className="block text-[12.5px] text-ink-muted">C’est le temps d’un indice, pas celui de ton patrimoine.
              <Help text={'MSCI World, en dollars et sans les dividendes : du plus haut d’avant la crise au jour où il l’a retrouvé.\n\nTes titres peuvent remonter plus vite, plus lentement, ou jamais.'} /></span></p>
        </div>
        <ul className="space-y-3">
          {r.parts.map((p) => { const after = p.now + (p.change ?? 0), down = (p.change ?? 0) < -0.5; return (
            <li key={p.name}>
              <div className="flex justify-between gap-3 text-[13.5px]"><span className="min-w-0 truncate text-ink">{p.name}</span>
                <span className="flex shrink-0 gap-4 whitespace-nowrap"><span className={down ? 'text-accent-red' : 'text-ink-muted'}>{p.change === null ? 'pas calculé' : down ? minus(p.change) : 'inchangé'}</span>
                  <span className="min-w-[80px] text-right font-medium text-ink">{eur0(after)}</span></span></div>
              {p.now > 0 && <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-line-soft">
                <span className="bg-brand" style={{ width: `${(Math.max(0, after) / widest) * 100}%` }} />
                {down && <span className="bg-accent-red/40" style={{ width: `${(Math.min(p.now, -p.change!) / widest) * 100}%` }} />}
              </div>}
            </li>); })}
        </ul>
      </div>
    </DashCard>
  );
}
