import { useState, type ReactNode } from 'react';
import type { AppState, RetirementPlan } from '@/types';
import { ageNow, assumptions, plannedMonthly, RETIREMENT_DEFAULTS, retirementOf, savedSoFar, SCENARIOS, type ScenarioKey } from '@/retirement';
import { eur0, fr, plural } from '@/format';
import { BAND_CLASS } from '@/components/market/SessionBand';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { Answer, NumberField, str } from '@/components/future/fields';

const pctText = (v: number) => `${str(v)}\u00a0%`;
const Toggle = ({ on, onClick }: { on: boolean; onClick: () => void }) => <button type="button" aria-expanded={on} onClick={onClick} className="text-[13px] font-semibold text-brand hover:underline">{on ? 'Terminé' : 'Modifier'}</button>;
const INFO = <>à lire sur <a href="https://www.info-retraite.fr/portail-info/services/mon-estimation-retraite" target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">info-retraite.fr</a>, montant net, en euros d’aujourd’hui</>;

/** Tab « Retraite »: what the pension and the savings would give each month, against what the user wants. */
export default function RetirementTab({ state, set, curve }: { /** What the savings could become, year after year. */ curve: ReactNode; state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const today = new Date();
  const p = state.retirement ?? {};
  const [scenario, setScenario] = useState<ScenarioKey>('mid');
  const r = retirementOf(state, today, scenario);
  const [answers, setAnswers] = useState(!r);
  // Nothing answered yet when the tab opens: the questions come before the curve (and nothing moves while typing).
  const [askFirst] = useState(!r);
  const [supposed, setSupposed] = useState(false);
  const save = (patch: Partial<RetirementPlan>) => set((s) => ({ ...s, retirement: { ...s.retirement, ...patch } }));
  const age = ageNow(p, today.getFullYear());
  const gap = r && r.wanted > 0 ? r.total - r.wanted : null;
  const top = r ? Math.max(r.total, r.wanted, 1) : 1;
  const monthly = p.monthly ?? plannedMonthly(state, today.getMonth());
  const { rates, inflation } = assumptions(state), draw = p.drawYears ?? RETIREMENT_DEFAULTS.drawYears;
  return (
    <>
      <section aria-label="À la retraite" className={`${BAND_CLASS} grid gap-7 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]`}>
        <div>
          <div className="text-[13px] text-[#e9dccd]">À la retraite, chaque mois{r && ` · scénario ${SCENARIOS.find((s) => s.key === scenario)!.label.toLowerCase()}`}</div>
          <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{r ? eur0(r.total) : '—'}</div>
          {r ? (
            <>
              <div className="num text-[13px] text-[#e9dccd]">en euros d’aujourd’hui, {r.years > 0 ? `dans ${plural(r.years, 'an')}` : 'dès maintenant'}</div>
              {gap !== null && <span className={`num mt-3 inline-block rounded-full px-3 py-0.5 text-[13px] font-semibold ${gap >= 0 ? 'bg-[#c9f0d6] text-[#17492b]' : 'bg-[#ffd8a8] text-[#5c3a08]'}`}>{gap >= 0 ? `${eur0(gap)} de plus que ton but` : `il manque ${eur0(-gap)} pour ton but`}</span>}
            </>
          ) : <p className="mt-1 text-[13px] text-[#e9dccd]">Réponds aux questions juste en dessous : ton âge, ton âge de départ et ta pension.</p>}
        </div>
        {r && (
          <div className="min-w-0">
            <div className="text-[13px] text-[#e9dccd]">D’où ça viendrait</div>
            <div className="num relative mt-8">
              <div className="flex h-9 overflow-hidden rounded-lg bg-white/10">
                {r.pension > 0 && <span className="bg-[#e8d5c0]" style={{ width: `${(r.pension / top) * 100}%` }} title={`Pension : ${eur0(r.pension)}`} />}
                {r.fromSavings > 0 && <span className="bg-[#c4cf8f]" style={{ width: `${(r.fromSavings / top) * 100}%` }} title={`Ton épargne : ${eur0(r.fromSavings)}`} />}
              </div>
              {r.wanted > 0 && <><i aria-hidden="true" className="absolute -bottom-2 -top-2 border-l-2 border-dashed border-white" style={{ left: `calc(${(r.wanted / top) * 100}% - 1px)` }} />
                <span className="absolute -top-7 whitespace-nowrap text-[12.5px] font-semibold" style={r.wanted / top > 0.8 ? { right: `${100 - (r.wanted / top) * 100}%` } : { left: `${(r.wanted / top) * 100}%` }}>ton but : {eur0(r.wanted)}</span></>}
            </div>
            {/* Under the bar, not in it: a small share would cut its amount. */}
            <div className="num mt-3.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#e9dccd]">
              {r.pension > 0 && <span className="whitespace-nowrap"><span className="text-[#e8d5c0]">●</span> Pension <b className="font-semibold text-white">{eur0(r.pension)}</b></span>}
              {r.fromSavings > 0 && <span className="whitespace-nowrap"><span className="text-[#c4cf8f]">●</span> Ton épargne <b className="font-semibold text-white">{eur0(r.fromSavings)}</b></span>}
            </div>
            <p className="num mt-3 text-[13px] text-[#e9dccd]">Ton épargne serait de <b className="font-semibold text-white">{eur0(r.capital)}</b> le jour du départ, en euros d’aujourd’hui. Tu y puiserais pendant {plural(r.drawYears, 'an')}, jusqu’à {r.leaveAge + r.drawYears} ans.</p>
          </div>
        )}
        {r && (
          <div role="radiogroup" aria-label="Scénario" className="grid gap-3 sm:grid-cols-3 lg:col-span-2">
            {SCENARIOS.map((s) => {
              const total = retirementOf(state, today, s.key)!.total, on = s.key === scenario, d = total - r.wanted;
              return (
                <button key={s.key} type="button" role="radio" aria-checked={on} onClick={() => setScenario(s.key)} title={`Voir le détail si tes placements rapportent ${pctText(rates[s.key])} par an`}
                  className={`num rounded-xl border-[1.5px] px-3.5 py-3 text-left transition ${on ? 'border-white bg-white/[0.16]' : 'border-white/20 bg-white/[0.07] hover:bg-white/[0.12]'}`}>
                  <span className="block text-[13px] text-[#e9dccd]"><b className="font-semibold text-white">{s.label}</b> · {pctText(rates[s.key])} par an</span>
                  <span className="font-display mt-0.5 block text-[25px] font-semibold leading-tight">{eur0(total)}</span>
                  {r.wanted > 0 && <span className={`mt-1 inline-block rounded-full px-2.5 py-px text-[12px] font-semibold ${d >= 0 ? 'bg-[#c9f0d6] text-[#17492b]' : 'bg-[#ffd8a8] text-[#5c3a08]'}`}>{d >= 0 ? `${eur0(d)} de plus` : `il manque ${eur0(-d)}`}</span>}
                </button>
              );
            })}
          </div>
        )}
      </section>
      {!askFirst && curve}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <DashCard label="Tes réponses">
          <DashTitle title="Tes réponses" right={<Toggle on={answers} onClick={() => setAnswers((v) => !v)} />} />
          <div className="mt-1">
            {answers ? (
              <>
                <NumberField label="Ton âge" value={age} unit="ans" onChange={(v) => save({ age: v, ageYear: today.getFullYear() })} />
                <NumberField label="Tu voudrais partir à" value={p.leaveAge} unit="ans" onChange={(v) => save({ leaveAge: v })} />
                <NumberField label="Ta pension" hint={INFO} value={p.pension} unit="€ / mois" onChange={(v) => save({ pension: v })} />
                <NumberField label="Ce que tu voudrais" hint="facultatif, pour vivre comme tu veux" value={p.wanted} unit="€ / mois" onChange={(v) => save({ wanted: v })} />
                {age !== undefined && p.leaveAge !== undefined && p.leaveAge < age && <p role="alert" className="pt-2 text-[13px] text-accent-red">L’âge de départ est avant ton âge actuel.</p>}
              </>
            ) : (
              <>
                <Answer label="Départ prévu" value={r ? `à ${r.leaveAge} ans, dans ${plural(r.years, 'an')}` : '—'} />
                <Answer label="Ta pension" hint={INFO} value={p.pension !== undefined ? `${eur0(p.pension)} par mois` : '—'} />
                <Answer label="Ce que tu voudrais" value={p.wanted ? `${eur0(p.wanted)} par mois` : 'pas de but'} />
              </>
            )}
          </div>
        </DashCard>
        <DashCard label="Ce que ça suppose">
          <DashTitle title="Ce que ça suppose" right={<Toggle on={supposed} onClick={() => setSupposed((v) => !v)} />} />
          <div className="mt-1">
            <Answer label="Tu as déjà de côté" hint="livrets, placements et épargne salariale" value={eur0(savedSoFar(state))} />
            {supposed ? (
              <>
                <NumberField label="Tu mets de côté" value={monthly} unit="€ / mois" onChange={(v) => save({ monthly: v })} />
                {SCENARIOS.map((s) => <NumberField key={/* the other two follow the middle one until they are typed */ s.key === 'mid' ? 'mid' : `${s.key}-${rates.mid}`} label={`Tes placements rapportent, ${s.label.toLowerCase()}`} value={rates[s.key]} unit="% / an" onChange={(v) => save({ [s.field]: v === undefined ? undefined : Math.min(v, 15) })} />)}
                <NumberField label="Les prix montent de" value={inflation} unit="% / an" onChange={(v) => save({ inflation: v === undefined ? undefined : Math.min(v, 15) })} />
                <NumberField label="Tu puises dedans pendant" value={draw} unit="ans" onChange={(v) => save({ drawYears: v ? Math.min(v, 60) : undefined })} />
                <button type="button" onClick={() => { save({ monthly: undefined, rate: undefined, rateLow: undefined, rateHigh: undefined, inflation: undefined, drawYears: undefined }); setSupposed(false); }} className="mt-2 text-[13px] font-semibold text-brand hover:underline">Revenir aux valeurs de départ</button>
              </>
            ) : (
              <>
                <Answer label="Tu mets de côté" hint={p.monthly === undefined ? 'd’après l’épargne prévue au Budget' : undefined} value={`${eur0(monthly)} par mois`} />
                <Answer label="Tes placements rapportent" hint="prudent, moyen, favorable" value={`${SCENARIOS.map((s) => str(rates[s.key])).join(' · ')}\u00a0% par an`} />
                <Answer label="Les prix montent de" value={`${fr(inflation, inflation % 1 ? 1 : 0)}\u00a0% par an`} />
                <Answer label="Tu puises dedans pendant" value={plural(draw, 'an')} />
              </>
            )}
          </div>
        </DashCard>
      </div>
      {askFirst && curve}
      <p className="text-[12.5px] text-ink-muted">Un ordre de grandeur, pas une promesse : les rendements et la hausse des prix sont des hypothèses que tu peux changer, les mêmes pour ta retraite et pour la courbe. Avant impôts et frais.</p>
    </>
  );
}
