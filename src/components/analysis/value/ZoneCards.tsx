import { FIRST } from '@/format';
import { useReducer, type ReactNode } from 'react';
import { returnAt, soldAt, worthOf, type Mark, type Plan, type Position } from '@/valuation';
import { inZone, money } from '@/valuationWords';
import { readDrawn, writeDrawn } from '@/titleChart/store';
import { Seg } from '@/components/analysis/chart/Seg';
import Help from '@/components/analysis/Help';
import EveningOff from '@/components/analysis/EveningOff';
import type { PriceZone } from '@/components/analysis/value/useZones';

const card = 'num flex flex-col rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card px-[18px] py-4 shadow-[0_2px_0_rgb(var(--line))]';
const MARGINS = ['0', '10', '20', '30'] as const;
export type Margin = (typeof MARGINS)[number];
const yearly = (y: number) => `${y <= -0.5 ? '−' : ''}${Math.abs(Math.round(y))}\u00a0% par an`;
/** Where the prices of a zone come from, in a word: the day of the video, with its year once it is over. */
function origin(z: PriceZone): string {
  if (z.from !== 'tino' || !z.date) return z.from === 'toi' ? 'à toi' : 'calculée';
  return `Tino, ${new Date(`${z.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(z.date.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) }).replace(...FIRST)}`;
}
const pct = (x: number) => Math.round(Math.abs(x) * 100);

/** The price alert of the chart, set from here: it rings once the price comes down to `at`. */
function AlertButton({ symbol, at, ccy, price }: { symbol: string; at: number; ccy: string; price: number }) {
  const [, again] = useReducer((n: number) => n + 1, 0), v = Math.round(at * 100) / 100, s = readDrawn(symbol), on = s.alertes.some((a) => a.v === v);
  if (price <= v) return <p className="mt-auto pt-3 text-[13px] text-ink-muted">Le cours y est déjà : pas d’alerte à créer.</p>;
  return (
    <div className="mt-auto">
    <button type="button" aria-pressed={on} title={on ? 'Clique pour retirer cette alerte' : 'L’alerte se voit sur le graphique, et dans « À regarder aujourd’hui » quand le cours y arrive (titres détenus ou suivis)'}
      onClick={() => { writeDrawn(symbol, { ...s, alertes: on ? s.alertes.filter((a) => a.v !== v) : [...s.alertes, { v, up: false, d: new Date().toISOString().slice(0, 10) }] }); again(); }}
      className={`rounded-full border-[1.5px] px-3.5 py-1.5 text-[13px] font-semibold ${on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong text-ink hover:bg-bg-hover'}`}>{on ? `Alerte à ${money(v, ccy)} ✓` : 'Créer une alerte'}</button>
    {on && <EveningOff className="mt-2.5" />}
    </div>
  );
}

/** The two zones under the price, each read twice (chart, then usual prices), and the usual price with a margin of safety. */
export default function ZoneCards({ symbol, price, ccy, zones, on, pos, eps, plan, own, margin, onMargin, onHot }: {
  symbol: string; price: number; ccy: string; zones: PriceZone[]; on: Mark[]; pos: Position | null; eps: number | null; plan: Plan | null; /** The user's own settings: kept as they are. */ own: boolean; margin: Margin; onMargin: (m: Margin) => void; onHot: (i: number | null) => void;
}) {
  const m = (x: number) => money(x, ccy), has = !!pos && pos.state !== 'none', target = eps && plan ? worthOf(eps, plan) : null;
  const row = (name: string, x: ReactNode) => <div className="flex justify-between gap-4"><dt className="text-ink-muted">{name}</dt><dd className="text-right text-ink">{x}</dd></div>;
  return (
    <section className="grid gap-3 lg:grid-cols-3" aria-label="Zones de prix">
      {zones.map((z, i) => {
        const found = inZone(on, z.lo, z.hi), goal = target !== null && target >= z.lo && target <= z.hi, above = has && z.lo > pos.hi, mid = (z.lo + z.hi) / 2, here = eps && plan ? { ...plan, exit: own ? plan.exit : soldAt(plan.exit, mid / eps) } : null, y = eps && here ? returnAt(eps, here, mid) : null, flat = eps && here ? returnAt(eps, { ...here, growth: 0 }, mid) : null;
        const tag = above ? 'au-dessus du prix habituel' : found.length || goal ? 'graphique + valorisation' : 'graphique seul';
        return (
          <div key={i} className={card} onMouseEnter={() => onHot(i)} onMouseLeave={() => onHot(null)}>
            <div className="flex items-center justify-between gap-2"><h4 className="text-[14px] font-semibold text-ink">Zone {i + 1}<span className="font-normal text-ink-muted" title={z.from === 'tino' ? 'Prix relevés sur le graphique montré dans la vidéo' : z.from === 'toi' ? 'Zone que tu as réglée sur le graphique' : 'Zone trouvée par le calcul de l’appli sur les cours'}> · {origin(z)}</span></h4><span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${!above && (found.length || goal) ? 'bg-gain/15 text-gain' : 'bg-bg-hover text-ink-muted'}`}>{tag}</span></div>
            <div className="mt-1 font-display text-[25px] font-bold leading-tight text-ink">{m(z.lo).replace(/\u00a0\D+$/, '')} à {m(z.hi)}</div>
            <div className="text-[13px] text-ink-muted">{price > z.hi ? `si le cours baisse de ${pct(1 - z.hi / price)} à ${pct(1 - z.lo / price)}\u00a0%` : price >= z.lo ? 'le cours y est en ce moment' : 'le cours est déjà passé dessous'}</div>
            <dl className="mb-3.5 mt-3 flex flex-col gap-1.5 text-[13.5px]">
              {row('Graphique', <>{z.why}{z.tip && <>{'\u2060'}<Help text={z.tip} /></>}</>)}
              {has && row('Valorisation', found.length || goal ? <>{found.map((x) => <div key={x.key}>{x.name} <b>{m(x.price)}</b></div>)}{goal && <div>Objectif {plan!.goal.toLocaleString('fr-FR')}{'\u00a0'}% par an <b>{m(target!)}</b></div>}</> : 'aucun prix dans la zone')}
            </dl>
            {y !== null && (
              <div className="mb-3.5 flex flex-col gap-1 border-t border-line pt-2.5 text-[13.5px]">
                <div className="text-ink-muted">Si tu achètes ici et gardes {plan!.years} ans<Help text="En achetant au milieu de la zone, avec les réglages de l’onglet « Simuler mon objectif ». Tant que tu n’y changes rien, on ne compte jamais sur une revente plus chère que ton achat. Si le bénéfice baisse ou si l’action se revend moins cher, tu peux perdre de l’argent." /></div>
                {plan!.growth > 0 && flat !== null && <div className="flex justify-between gap-4 text-ink"><span>bénéfice qui ne bouge plus</span><b>{yearly(flat)}</b></div>}
                <div className="flex justify-between gap-4 text-ink"><span>{plan!.growth > 0 ? `bénéfice qui monte de ${plan!.growth.toLocaleString('fr-FR')}\u00a0% par an` : 'bénéfice qui ne bouge plus'}</span><b>{yearly(y)}</b></div>
                <div className="text-[12.5px] text-ink-muted">et une revente à {here!.exit.toLocaleString('fr-FR')} fois le bénéfice. Ce n’est pas une prévision.</div>
              </div>
            )}
            <AlertButton symbol={symbol} at={z.hi} ccy={ccy} price={price} />
          </div>
        );
      })}
      {!zones.length && <div className={`${card} text-[13.5px] text-ink-muted`}><h4 className="text-[14px] font-semibold text-ink">Zones de prix</h4><p className="mt-2">Le graphique ne montre aucun plancher net sous le cours.</p></div>}
      {has && (
        <div className={card}>
          <div className="flex items-center justify-between"><h4 className="text-[14px] font-semibold text-ink">Avec une marge de sécurité</h4><Help text="Le milieu de la fourchette de prix habituels, moins une réduction que tu choisis pour te protéger d’une erreur d’estimation." /></div>
          <div className="mt-1 font-display text-[25px] font-bold leading-tight text-ink">{m(pos.mid * (1 - Number(margin) / 100))}</div>
          <div className="text-[13px] text-ink-muted">milieu de la fourchette ({m(pos.mid)}) moins {margin}{'\u00a0'}%<br />Aujourd’hui : {price > pos.mid ? `aucune marge, le cours est ${pct(price / pos.mid - 1)}\u00a0% au-dessus du milieu` : `marge de ${pct(1 - price / pos.mid)}\u00a0%`}</div>
          <div className="my-3 self-start"><Seg label="Marge de sécurité" value={margin} items={MARGINS.map((id) => ({ id, label: `${id}\u00a0%` }))} onPick={onMargin} /></div>
          <AlertButton symbol={symbol} at={pos.mid * (1 - Number(margin) / 100)} ccy={ccy} price={price} />
        </div>
      )}
    </section>
  );
}
