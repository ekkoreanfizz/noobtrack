import { MAX_EXIT, MAX_GROWTH, growthFor, growthOf, returnAt, worthOf, type Plan, type ValuationData } from '@/valuation';
import { money } from '@/valuationWords';

const f = (x: number, d = x % 1 ? 1 : 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), p1 = (x: number) => `${f(x, 1)}\u00a0%`;

/** « Simuler mon objectif »: the most to pay today for the yearly return wanted, with the user's own assumptions. */
export default function Simulator({ data, eps, plan, onPlan, usualPer, price, ccy }: { data: ValuationData; eps: number; plan: Plan; onPlan: (p: Plan) => void; usualPer: number | null; price: number; ccy: string }) {
  const v = worthOf(eps, plan), y = returnAt(eps, plan, price), need = v < price ? growthFor(eps, plan, price) : null, past = growthOf(data, 'eps');
  const slide = (k: keyof Plan, label: string, min: number, max: number, step: number, unit: string, hint = '') => (
    <label key={k} className="mb-2.5 block"><span className="flex justify-between gap-3 text-[13.5px] text-ink"><span>{label}{hint && <span className="text-ink-muted"> ({hint})</span>}</span><b>{f(plan[k])}{unit && `\u00a0${unit}`}</b></span>
      <input type="range" min={min} max={max} step={step} value={plan[k]} onChange={(e) => onPlan({ ...plan, [k]: Number(e.target.value) })} className="mt-1 w-full accent-[rgb(var(--brand))]" /></label>
  );
  const hint = past ? `${past.pct < 0 ? '−' : ''}${p1(Math.abs(past.pct))} par an de ${past.from} à ${past.to}${past.pct > MAX_GROWTH ? `, plafonnée à ${MAX_GROWTH}\u00a0% au départ` : ''}` : 'passé inconnu : 5\u00a0% au départ';
  return (
    <div className="num grid gap-7 lg:grid-cols-[1.15fr_1fr]">
      <div>{slide('goal', 'Rendement visé par an', 4, 15, 0.5, '%')}{slide('growth', 'Croissance du bénéfice par an', 0, 25, 0.1, '%', hint)}
        <details><summary className="cursor-pointer py-1.5 text-[13.5px] font-semibold text-brand">Plus de réglages : revente, durée, dividende</summary><div className="pt-1.5">
          {slide('exit', 'PER à la revente', 5, 60, 0.5, '', [usualPer ? `habituel : ${f(usualPer, 1)}` : '', `aujourd’hui : ${f(price / eps, 1)}`, 'au départ, le plus bas des deux' + (Math.min(usualPer ?? Infinity, price / eps) > MAX_EXIT ? `, plafonné à ${MAX_EXIT}` : '')].filter(Boolean).join(', '))}{slide('years', 'Durée', 3, 10, 1, 'ans')}{slide('payout', 'Part du bénéfice versée en dividende', 0, 100, 1, '%')}</div></details>
      </div>
      <div className="self-start rounded-xl bg-bg-hover/70 px-[18px] py-4 text-[13.5px] text-ink">
        <div className="text-[13px] text-ink-muted">Prix pour atteindre ce rendement</div>
        <div className={`font-display text-[34px] font-bold leading-tight ${v < price ? 'text-accent-red' : 'text-gain'}`}>{money(v, ccy)}</div>
        <p className="text-[13px] text-ink-muted">{Math.round(Math.abs(v / price - 1) * 100)}{'\u00a0'}% {v < price ? 'sous le' : 'au-dessus du'} cours actuel</p>
        {y !== null && <p className="mt-2">Au cours de {money(price, ccy, 2)}, ce scénario rapporterait <b>{y < 0 ? '−' : ''}{p1(Math.abs(y))} par an</b>, dividendes compris.</p>}
        {need !== null && <p className="mt-2">Pour viser {f(plan.goal)}{'\u00a0'}% à ce cours, le bénéfice devrait croître de <b>{p1(need)} par an</b>.</p>}
        <p className="mt-2 text-[12.5px] text-ink-muted">Un calcul avec tes réglages, pas une prévision. Avant impôts et frais.</p>
      </div>
    </div>
  );
}
