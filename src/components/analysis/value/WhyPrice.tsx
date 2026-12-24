import { impliedGrowth, isBank, steadyGrowth, threeYears, type Mark, type Plan } from '@/valuation';
import { money, netNet, reasons } from '@/valuationWords';
import type { Valuation } from '@/useValuation';
import { useStateRate } from '@/useValuation';
import Help from '@/components/analysis/Help';

const f1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), p1 = (x: number) => `${f1(x)}\u00a0%`;
function Bars({ items }: { items: { label: string; v: number; soft?: boolean }[] }) {
  const top = Math.max(0.1, ...items.map((x) => x.v));
  return <>{items.map((x) => <div key={x.label} className="mt-2.5"><div className="text-[13px] text-ink">{x.label}</div><div className="mt-0.5 flex items-center gap-3"><div className="flex-1"><i className={`block h-[15px] rounded ${x.soft ? 'bg-line-strong' : 'bg-brand'}`} style={{ width: `${Math.max(1, (x.v / top) * 100)}%` }} /></div><b className="w-[62px] text-right text-[14px] text-ink">{p1(x.v)}</b></div></div>)}</>;
}

/** What can explain the price and what calls for caution, the growth it takes for granted, a risk-free rate, and every ratio. */
export default function WhyPrice({ v, marks, name, plan, eps, price }: { v: Valuation; marks: Mark[]; name: string; plan: Plan | null; eps: number | null; price: number }) {
  const rate = useStateRate(), { data } = v, { good, care } = reasons(data, price, v.divs, rate), bank = isBank(data), fcf = threeYears(data, 'fcf')(Date.now()), goal = plan?.goal ?? 10;
  const implied = !bank && fcf ? impliedGrowth(fcf, goal, price) : null, real = steadyGrowth(data, 'fcf'), of = (k: Mark['key']) => marks.find((m) => m.key === k), last = data.balance?.at(-1), net = bank ? null : netNet(last, data.accounts ?? '');
  const list = (title: string, l: string[], none: string) => <div><h4 className="text-[14px] font-semibold text-ink">{title}</h4>{l.length ? <ul className="mt-1 list-disc pl-[18px] text-[13.5px] text-ink">{l.map((x) => <li key={x} className="my-1">{x}</li>)}</ul> : <p className="mt-1 text-[13.5px] text-ink-muted">{none}</p>}</div>;
  const per = of('per'), rows: { name: string; what: string; now?: number; usual?: number }[] = [
    { name: 'PER', what: 'cours ÷ bénéfice', now: per?.now, usual: per?.usual }, { name: 'PEG', what: `PER ÷ croissance choisie dans le simulateur${plan ? ` (${p1(plan.growth)})` : ''}`, now: per && plan && plan.growth > 0 ? per.now / plan.growth : undefined },
    { name: 'P/FCF', what: 'cours ÷ argent disponible, moyenne sur 3 ans', now: of('fcf')?.now, usual: of('fcf')?.usual }, { name: 'P/OCF', what: 'cours ÷ argent encaissé', now: of('ocf')?.now, usual: of('ocf')?.usual }, { name: 'P/B', what: 'cours ÷ capitaux propres', now: of('pb')?.now, usual: of('pb')?.usual },
  ];
  return (
    <div className="num">
      <div className="grid gap-7 lg:grid-cols-2">{list('Ce qui peut l’expliquer', good, 'Rien de net dans ses comptes.')}{list('Ce qui invite à la prudence', care, 'Rien de net dans ses comptes.')}</div>
      <div className="mt-4 grid gap-9 border-t border-line pt-4 lg:grid-cols-2">
        <div><h4 className="text-[15px] font-semibold text-ink">La croissance que le cours suppose<Help text="On part du cours et on cherche la croissance de l’argent disponible qu’il faudrait pendant 10 ans, puis 2,5 % par an (calcul appelé « reverse DCF »)." /></h4>
          {implied !== null ? <><p className="text-[13px] text-ink-muted">Ce qu’il faudrait à l’argent disponible pour que tu gagnes {goal.toLocaleString('fr-FR')}{'\u00a0'}% par an.</p>
            <Bars items={[{ label: implied < 0 ? 'Croissance qu’il faudrait, par an (une baisse suffirait)' : 'Croissance qu’il faudrait, par an', v: implied }, ...(real ? [{ label: `Croissance réelle par an, de ${real.from} à ${real.to} (moyennes de 3 ans)`, v: real.pct, soft: true }] : [])]} /></>
            : <p className="mt-1 text-[13px] text-ink-muted">{bank ? 'Ce calcul n’a pas de sens pour une banque ou une assurance.' : 'Pas d’argent disponible positif sur 3 ans : ce calcul n’est pas possible.'}</p>}</div>
        <div><h4 className="text-[15px] font-semibold text-ink">Face à un placement sans risque</h4>
          {eps ? <><p className="text-[13px] text-ink-muted">Ce que rapportent {money(100, v.ccy)} investis, par an.</p>
            <Bars items={[{ label: `${name} : bénéfice ÷ cours (l’inverse du PER)`, v: (eps / price) * 100 }, ...(rate !== null ? [{ label: 'État américain à 10 ans', v: rate, soft: true }] : [])]} /></> : <p className="mt-1 text-[13px] text-ink-muted">Pas de bénéfice positif à comparer.</p>}</div>
      </div>
      <details className="mt-4 border-t border-line pt-2"><summary className="cursor-pointer py-1.5 text-[13.5px] font-semibold text-brand">Voir tous les ratios (PER, PEG, P/FCF, P/OCF, P/B)</summary>
        <table className="mt-1 w-full text-[13.5px]"><thead><tr className="text-[12.5px] text-ink-muted"><th className="py-1.5 text-left font-normal">Ratio</th><th className="text-right font-normal">Aujourd’hui</th><th className="text-right font-normal">Habituel sur 10 ans</th><th className="text-right font-normal">Écart</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name} className="border-t border-line"><td className="py-2"><b className="text-ink">{r.name}</b><div className="text-[12.5px] text-ink-muted">{r.what}</div></td><td className="text-right font-semibold text-ink">{r.now ? f1(r.now) : '—'}</td><td className="text-right text-ink">{r.usual ? f1(r.usual) : '—'}</td><td className="text-right text-ink">{r.now && r.usual ? `${r.now >= r.usual ? '+' : '−'}${p1(Math.abs(r.now / r.usual - 1) * 100)}` : '—'}</td></tr>)}</tbody></table>
        {net && <p className="mt-3 text-[13px] text-ink-muted"><b className="text-ink">Bilan {last!.end.slice(0, 4)} :</b> {net}</p>}</details>
    </div>
  );
}
