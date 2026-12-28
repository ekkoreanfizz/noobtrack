import Amount from '@/components/Amount';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EmployeeMove, EmployeePlan } from '@/types';
import { chartTip } from '@/components/ChartTip';
import { barScale } from '@/curveScale';
import { eur0 } from '@/format';
import { isRetirementPlan, MOVE_LABELS } from '@/employee';

export const PLAN_COLORS = ['#c4cf8f', '#8fc1d6', '#e8d5c0', '#f0c674', '#d9c2f0'];
const KINDS = [
  { key: 'versement', label: 'Tes versements', color: '#e8d5c0' },
  { key: 'abondement', label: MOVE_LABELS.abondement, color: '#c9f0d6' },
  { key: 'interessement', label: MOVE_LABELS.interessement, color: '#e3b5d3' },
  { key: 'participation', label: MOVE_LABELS.participation, color: '#f0c674' },
] as const;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2';

/** Band of the Épargne salariale page: total, available and locked parts, split between plans, and what went in month by month this year. */
export default function EmployeeHero({ plans, moves, year, onFill }: { plans: EmployeePlan[]; moves: EmployeeMove[]; year: number; /** Types the available part of a plan. */ onFill: (p: EmployeePlan) => void }) {
  const total = plans.reduce((s, p) => s + p.balance, 0);
  // A retirement plan is locked; for the others, only the statement says what is available.
  const unknown = plans.filter((p) => p.available === undefined && !isRetirementPlan(p.kind) && p.balance > 0.5);
  const available = plans.reduce((s, p) => s + Math.min(p.available ?? 0, p.balance), 0);
  const locked = plans.filter((p) => !unknown.includes(p)).reduce((s, p) => s + p.balance - Math.min(p.available ?? 0, p.balance), 0);
  const part = (v: number) => (!unknown.length ? eur0(v) : v > 0.5 ? `au moins ${eur0(v)}` : 'à renseigner');
  const size = unknown.length ? 'text-[15px]' : 'text-[19px]';
  const oldest = plans.map((p) => p.balanceDate).filter(Boolean).sort()[0];
  const lock = [...new Set(plans.map((p) => p.kind))].map((k) => (isRetirementPlan(k) ? `retraite pour le ${k}` : k === 'Autre' ? 'selon le règlement' : `5 ans pour le ${k}`)).join(', ');
  const inYear = moves.filter((m) => m.date.startsWith(String(year)) && plans.some((p) => p.id === m.planId));
  const months = MONTHS.map((label, i) => {
    const mm = `${year}-${String(i + 1).padStart(2, '0')}`;
    const row: Record<string, number | string | null> = { label };
    for (const k of KINDS) row[k.key] = inYear.filter((m) => m.kind === k.key && m.date.startsWith(mm)).reduce((s, m) => s + m.amount, 0) || null;
    return row;
  });
  const sum = (k: string) => inYear.filter((m) => m.kind === k).reduce((s, m) => s + m.amount, 0);
  const put = KINDS.reduce((s, k) => s + sum(k.key), 0);
  const fromCompany = sum('abondement') + sum('interessement') + sum('participation');
  const scale = barScale(months.map((m) => KINDS.reduce((s, k) => s + (Number(m[k.key]) || 0), 0)));
  const used = KINDS.filter((k) => sum(k.key) > 0);

  return (
    <section aria-label="Épargne salariale" className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] p-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Épargne salariale · {plans.length} plan{plans.length > 1 ? 's' : ''}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={total} /></div>
        <div className="num mt-2 flex flex-wrap gap-2 text-[12.5px]">
          {fromCompany > 0.5 && <span className="rounded-full bg-white/15 px-2 py-0.5 font-medium text-[#c9f0d6]" title="Abondement, intéressement et participation reçus cette année">+{eur0(fromCompany)} de ton entreprise</span>}
          {oldest && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#f1e6da]" title="Les montants viennent de tes relevés : l’appli ne se connecte pas à ton gestionnaire">relevé du {dateFr(oldest)}</span>}
        </div>
        {total > 0 && (
          <>
            <div className="mt-6 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              {plans.filter((p) => p.balance > 0).map((p, i) => <i key={p.id} className="transition-[width] duration-500" style={{ width: `${(p.balance / total) * 100}%`, background: PLAN_COLORS[i % PLAN_COLORS.length] }} />)}
            </div>
            <div className="num mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {plans.filter((p) => p.balance > 0).map((p, i) => <span key={p.id} title={p.name} className="flex min-w-0 max-w-full gap-1"><span style={{ color: PLAN_COLORS[i % PLAN_COLORS.length] }}>●</span><span className="truncate">{p.name}</span>{Math.round((p.balance / total) * 100)}{'\u00a0'}%</span>)}
            </div>
          </>
        )}
        <div className="num amount-boxes band-foot mt-4 gap-2">
          <div className={box} title="Ce que tu peux retirer dès maintenant, d’après tes relevés"><div className="text-xs text-[#e9dccd]">Disponible</div><div className={`mt-0.5 font-medium ${size}`}>{part(available)}</div></div>
          <div className={box} title={`Bloqué : ${lock}, sauf cas de déblocage anticipé`}><div className="text-xs text-[#e9dccd]">Bloqué</div><div className={`mt-0.5 font-medium ${size}`}>{part(locked)}</div></div>
        </div>
        {unknown[0] && <button type="button" onClick={() => onFill(unknown[0])} title="Elle est écrite sur ton relevé" className="mt-3 rounded-full border border-white/35 px-4 py-1 text-[12.5px] font-medium hover:bg-white/10">Saisir la part disponible de {unknown[0].name}</button>}
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="num text-[13px] text-[#e9dccd]">Mis en {year} · <b className="font-medium text-white">{put > 0.5 ? `+${eur0(put)}` : '0 €'}</b>
          {fromCompany > 0.5 && put > 0.5 && <> dont {Math.round((fromCompany / put) * 100)}{'\u00a0'}% de ton entreprise</>}</span>
        {put <= 0.5 ? (
          <p className="mt-6 max-w-md text-[13px] text-[#e9dccd]">Les barres se dessineront avec tes versements, l’abondement, l’intéressement et la participation : note-les avec « Verser ».</p>
        ) : (
          <>
            <div className="mt-2 h-[220px] flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={0.14} />
                  <XAxis dataKey="label" tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                  <YAxis domain={scale.domain} ticks={scale.ticks} tickFormatter={scale.label} width={scale.width} tick={{ fill: '#e0cfbd', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.08)' }} content={chartTip({ value: (v) => eur0(v), name: (k) => KINDS.find((x) => x.key === k)?.label ?? String(k) })} />
                  {used.map((k, i) => <Bar key={k.key} dataKey={k.key} stackId="a" fill={k.color} radius={i === used.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={30} isAnimationActive={false} />)}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#e9dccd]">
              {used.map((k) => <span key={k.key} className="whitespace-nowrap"><span style={{ color: k.color }}>●</span> {k.label} <b className="font-medium text-white">{eur0(sum(k.key))}</b></span>)}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
