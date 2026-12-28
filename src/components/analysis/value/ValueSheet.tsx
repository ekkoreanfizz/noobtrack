import { useMemo, useState } from 'react';
import { growthOf, isBank, marksOf, positionOf, startPlan, trendOf, twelveMonths, type Mark, type MarkKey, type Plan } from '@/valuation';
import { usePeerPers, type Valuation } from '@/useValuation';
import { useZones } from '@/components/analysis/value/useZones';
import OldCloses from '@/components/OldCloses';
import ValueBand from '@/components/analysis/value/ValueBand';
import ZoneCards, { type Margin } from '@/components/analysis/value/ZoneCards';
import Gauges from '@/components/analysis/value/Gauges';
import TrendChart from '@/components/analysis/value/TrendChart';
import WhyPrice from '@/components/analysis/value/WhyPrice';
import Simulator from '@/components/analysis/value/Simulator';

type Tab = 'from' | 'why' | 'goal';
const SOURCES = { yahoo: 'Yahoo Finance', sec: 'comptes officiels déposés à la SEC (États-Unis)', esef: 'rapports annuels officiels européens', cmc: 'CompaniesMarketCap' };

/** « Prix »: the price against what the share usually costs, the zones where to look again, and why. Informs, never a signal. */
export default function ValueSheet({ v, symbol, name, peers }: { v: Valuation & { reload: () => void }; symbol: string; name: string; peers: { ticker: string; name: string }[] }) {
  const zones = useZones(symbol), found = usePeerPers(symbol, peers, v.status === 'ok' && !v.reading);
  const [picked, setPicked] = useState<Partial<Record<MarkKey, boolean>>>({}), [margin, setMargin] = useState<Margin>('10'), [mine, setMine] = useState<Plan | null>(null), [tab, setTab] = useState<Tab>('from'), [hot, setHot] = useState<number | null>(null);
  const marks = useMemo(() => (found.length > 1 ? marksOf(v.data, v.daily, v.divs, found) : v.marks), [v, found]), trend = useMemo(() => trendOf(v.daily), [v.daily]);
  if (v.status === 'loading' || !zones) return <p className="rounded-xl border border-line bg-bg-card px-4 py-3 text-[13.5px] text-ink-muted">Lecture de 10 ans de comptes et de cours… (la première fois peut prendre une vingtaine de secondes)</p>;
  if (v.status === 'error') return <p className="rounded-xl border border-line bg-bg-card px-4 py-3 text-[13.5px] text-ink">Les comptes ou les cours n’ont pas pu être lus ({v.reason?.replace(', réessaie dans un moment', '')}). {v.reading && 'L’appli réessaie toute seule. '}<button type="button" onClick={v.reload} className="font-semibold text-brand hover:underline">Réessayer</button></p>;
  const isOn = (m: Mark) => picked[m.key] ?? m.on, on = marks.filter(isOn), ok = v.status === 'ok', price = v.daily.at(-1)?.close ?? zones.price, ccy = ok ? v.ccy : zones.ccy;
  if (!price) return <p className="rounded-xl border border-line bg-bg-card px-4 py-3 text-[13.5px] text-ink">{v.reason}</p>;
  const pos = ok ? positionOf(price, on) : null, now = ok ? twelveMonths(v.data, 'eps')(Date.now()) : undefined, eps = now && now > 0 ? now : null, usual = marks.find((m) => m.key === 'per'), div = marks.find((m) => m.key === 'div');
  const start = eps ? startPlan(v.data, usual?.usual ?? price / eps, price / eps, eps, div ? (div.now / 100) * price : 0) : null, plan = mine ?? start, known = !!mine || !!growthOf(v.data, 'eps');
  const tabs: { id: Tab; label: string }[] = [{ id: 'from', label: 'D’où vient ce prix ?' }, { id: 'why', label: pos?.state === 'high' ? 'Pourquoi si chère ?' : 'Pourquoi ce prix ?' }, { id: 'goal', label: 'Simuler mon objectif' }];
  const last = v.data.years?.at(-1)?.end.slice(0, 4), year12 = v.data.ttm?.eps !== undefined;
  return (
    <div className="flex flex-col gap-3.5">
      {v.closes && <OldCloses info={v.closes} className="px-0.5 text-[13px] text-ink-muted" />}
      <ValueBand price={price} ccy={ccy} pos={pos} on={on} reason={v.reason} zones={zones} hot={hot} />
      {ok && <p className="px-0.5 text-[14px] text-ink-muted"><b className="text-ink">Une information, pas un signal.</b> « Chère » ne veut pas dire « à éviter », « bon marché » ne veut pas dire « à acheter ».</p>}
      <ZoneCards symbol={symbol} price={price} ccy={ccy} zones={zones.list} on={on} pos={pos} eps={eps} plan={known ? plan : null} own={!!mine} margin={margin} onMargin={setMargin} onHot={setHot} />
      {ok && <section className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line))]">
        <div role="tablist" aria-label="Le détail du prix" className="flex flex-wrap gap-0.5 border-b-[1.5px] border-line px-3">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`-mb-[1.5px] border-b-[3px] px-3.5 pb-2.5 pt-3 text-[14px] font-semibold ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-ink-muted hover:text-ink'}`}>{t.label}</button>)}</div>
        <div className="px-5 pb-5 pt-4">
          {tab === 'from' && <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,620px)]"><TrendChart daily={v.daily} trend={trend} ccy={v.ccy} name={name} /><Gauges marks={marks} isOn={isOn} onToggle={(m) => setPicked({ ...picked, [m.key]: !isOn(m) })} ccy={v.ccy} /></div>}
          {tab === 'why' && <WhyPrice v={v} marks={marks} name={name} plan={plan} eps={eps} price={price} />}
          {tab === 'goal' && (eps && plan ? <Simulator data={v.data} eps={eps} plan={plan} onPlan={setMine} usualPer={usual?.usual ?? null} price={price} ccy={v.ccy} /> : <p className="text-[13.5px] text-ink-muted">L’entreprise n’a pas de bénéfice positif sur les 12 derniers mois connus : ce calcul n’est pas possible.</p>)}
        </div>
      </section>}
      <details className="rounded-xl bg-warn-bg px-4 py-2.5 text-[12.5px] text-ink"><summary className="cursor-pointer font-semibold">Sources et calculs</summary><div className="mt-2 flex flex-col gap-1.5">
        {ok && <><p>Comptes : {(v.data.sources ?? []).map((s) => SOURCES[s]).join(', ')}{v.at ? `, lus le ${new Date(v.at).toLocaleDateString('fr-FR')}` : ''}. {year12 ? 'Bénéfice : 12 derniers mois publiés.' : `Bénéfice : année ${last}, car Yahoo Finance ne donne pas les 12 derniers mois de ce titre.`} Quand deux sources ne disent pas la même chose, les comptes officiels passent d’abord.</p>
          <p>Prix habituel : pour chaque repère, le milieu (la médiane) des ratios de chaque jour sur 10 ans, multiplié par le chiffre d’aujourd’hui. Entre deux comptes annuels, les 12 mois sont estimés par la moyenne des deux années. Un repère est compté s’il a au moins 8 ans de chiffres.{isBank(v.data) ? ' Banque ou assurance : la valeur comptable remplace la trésorerie.' : ''}</p>
          <p>« Pas chère » : parmi le quart des jours les moins chers de ces 10 ans. « Chère » : parmi le quart les plus chers. Taux de l’État américain : Yahoo Finance.</p></>}
        <p>Zones 1 et 2 : les deux premiers soutiens du graphique de l’onglet « Cours », avec tes changements. Cours : Yahoo Finance, non ajustés des dividendes. Règles fixes, sans IA. Ni avis, ni conseil.</p></div></details>
    </div>
  );
}
