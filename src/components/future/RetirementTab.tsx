import { useState, type ReactNode } from 'react';
import Help from '@/components/analysis/Help';
import type { AppState, RetirementPlan } from '@/types';
import { ageNow, assumptions, RETIREMENT_DEFAULTS, retirementOf, retirementAccounts, savedParts, withRate } from '@/retirement';
import { eur0, fr, plural } from '@/format';
import { BAND_CLASS } from '@/components/market/SessionBand';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { Answer, NumberField, str, toNum } from '@/components/future/fields';
import SavingsCurve from '@/components/future/SavingsCurve';

const TILE = 'num rounded-xl border-[1.5px] border-white/20 bg-white/[0.07] px-4 py-3';
/** A rate of the calculation, typed in the band: the figures above and the curve follow at once. */
function BandRate({ label, help, value, onChange, children }: { label: string; help: string; value: number; onChange: (v: number | undefined) => void; children?: ReactNode }) {
  const [text, setText] = useState(str(value));
  return (
    <div className={TILE}>
      <div className="text-[13px] text-[#e9dccd]">{label}<Help onBand text={help} /></div>
      <div className="mt-1 flex items-center gap-2 text-[14px]">
        <input inputMode="decimal" aria-label={`${label}, en % par an`} value={text} onChange={(e) => { setText(e.target.value); const v = toNum(e.target.value); onChange(v === undefined ? undefined : Math.min(v, 15)); }}
          className="font-display h-8 w-16 rounded-lg border-[1.5px] border-white/40 bg-white/10 px-2 text-center text-[18px] font-semibold text-white outline-none focus:border-white" />% par an
      </div>
      {children}
    </div>
  );
}
const Toggle = ({ on, onClick }: { on: boolean; onClick: () => void }) => <button type="button" aria-expanded={on} onClick={onClick} className="text-[13px] font-medium text-brand hover:underline">{on ? 'Terminé' : 'Modifier'}</button>;
const HELP = {
  inflation: 'La hausse des prix. Avec 2\u00a0% par an, ce qui coûte 100\u00a0€ aujourd’hui coûtera 102\u00a0€ dans un an. Elle est déjà retirée des montants de cette page.',
  rates: 'Ce que tes placements gagnent en moyenne chaque année, avant l’inflation. C’est une hypothèse, à régler toi-même. Tes livrets n’en dépendent pas\u00a0: ils gardent leur taux.',
  draw: 'Le nombre d’années pendant lesquelles tu te verses cette épargne, à partir de ton départ. À la fin, il n’en reste plus.',
};
const INFO = <>montant net, à lire sur <a href="https://www.info-retraite.fr/portail-info/services/mon-estimation-retraite" target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">info-retraite.fr</a></>;

/** Tab « Retraite »: what the pension and the savings would give each month, against what the user wants. */
export default function RetirementTab({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const today = new Date();
  const p = state.retirement ?? {};
  const r = retirementOf(state, today);
  const [answers, setAnswers] = useState(!r);
  // Nothing answered yet when the tab opens: the questions come before the curve (and nothing moves while typing).
  const [askFirst] = useState(!r);
  // Which accounts are for the retirement is the user's to say: asked first.
  // Counts the returns to the first rates, so that the fields show them again.
  const [starts, setStarts] = useState(0);
  const [supposed, setSupposed] = useState(p.counts === undefined);
  const save = (patch: Partial<RetirementPlan>) => set((s) => ({ ...s, retirement: { ...s.retirement, ...patch } }));
  const age = ageNow(p, today.getFullYear());
  const gap = r && r.wanted > 0 ? r.total - r.wanted : null;
  const top = r ? Math.max(r.total, r.wanted, 1) : 1;
  const monthly = p.monthly ?? 0;
  const { rate, inflation } = assumptions(state), draw = p.drawYears ?? RETIREMENT_DEFAULTS.drawYears;
  const parts = savedParts(state), accounts = retirementAccounts(state), counted = accounts.filter((a) => a.on);
  const pick = (id: string, on: boolean) => save({ counts: on ? [...counted.map((a) => a.id), id] : counted.filter((a) => a.id !== id).map((a) => a.id) });
  const curve = <SavingsCurve parts={parts} monthly={monthly} rate={rate} inflation={inflation} leaveIn={r && r.years > 0 ? r.years : undefined} age={r ? r.age : undefined} />;
  const livretText = `${fr(parts.livretRate, 1)}\u00a0% par an`;
  return (
    <>
      <section aria-label="À la retraite" className={`${BAND_CLASS} page-band grid content-between gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]`}>
        <div>
          <div className="text-[13px] text-[#e9dccd]">À la retraite, chaque mois</div>
          <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{r ? eur0(r.total) : '—'}</div>
          {r ? (
            <>
              <div className="num text-[13px] text-[#e9dccd]">en euros d’aujourd’hui, {r.years > 0 ? `dans ${plural(r.years, 'an')}` : 'dès maintenant'}</div>
              {gap !== null && <span className={`num mt-3 inline-block rounded-full px-3 py-0.5 text-[13px] font-medium ${gap >= 0 ? 'bg-[#c9f0d6] text-[#17492b]' : 'bg-[#ffd8a8] text-[#5c3a08]'}`}>{gap >= 0 ? `${eur0(gap)} de plus que ton but` : `il manque ${eur0(-gap)} pour ton but`}</span>}
            </>
          ) : <p className="mt-1 text-[13px] text-[#e9dccd]">Réponds aux questions juste en dessous : ton âge, ton âge de départ et ta pension.</p>}
        </div>
        {r && (
          <div className="min-w-0">
            <div className="text-[13px] text-[#e9dccd]">D’où ça viendrait</div>
            <div className="num relative mt-8">
              <div className="flex h-12 overflow-hidden rounded-xl bg-white/10">
                {r.pension > 0 && <span className="bg-[#e8d5c0]" style={{ width: `${(r.pension / top) * 100}%` }} title={`Pension : ${eur0(r.pension)}`} />}
                {r.fromSavings > 0 && <span className="bg-[#c4cf8f]" style={{ width: `${(r.fromSavings / top) * 100}%` }} title={`Ton épargne : ${eur0(r.fromSavings)}`} />}
              </div>
              {r.wanted > 0 && <><i aria-hidden="true" className="absolute -bottom-2 -top-2 border-l-2 border-dashed border-white" style={{ left: `calc(${(r.wanted / top) * 100}% - 1px)` }} />
                <span className="absolute -top-7 whitespace-nowrap text-[12.5px] font-medium" style={r.wanted / top > 0.8 ? { right: `${100 - (r.wanted / top) * 100}%` } : { left: `${(r.wanted / top) * 100}%` }}>ton but : {eur0(r.wanted)}</span></>}
            </div>
            {/* Under the bar, not in it: a small share would cut its amount. */}
            <div className="num mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[15px] text-[#e9dccd]">
              {r.pension > 0 && <span className="whitespace-nowrap"><span className="text-[#e8d5c0]">●</span> Pension <b className="font-medium text-white">{eur0(r.pension)}</b></span>}
              {r.fromSavings > 0 && <span className="whitespace-nowrap"><span className="text-[#c4cf8f]">●</span> Ton épargne <b className="font-medium text-white">{eur0(r.fromSavings)}</b></span>}
            </div>
          </div>
        )}
        {/* What the calculation supposes, typed on the spot: one return, not three. */}
        <div role="group" aria-label="Les taux du calcul" className="band-foot grid auto-cols-fr gap-3 sm:grid-flow-col lg:col-span-2">
          {!parts.onlyLivrets && <BandRate key={`r${starts}`} label="Tes placements rapportent" help={HELP.rates} value={rate} onChange={(v) => set((x) => ({ ...x, retirement: withRate(x.retirement, { rate: v, rateLow: undefined, rateHigh: undefined }) }))} />}
          {(parts.livrets > 0 || parts.onlyLivrets) && (
            <div className={TILE}><div className="text-[13px] text-[#e9dccd]">Tes livrets rapportent</div><div className="font-display mt-1 text-[20px] font-semibold leading-8">{livretText}</div>
              {parts.livretRate < inflation && <div className="text-[12.5px] text-[#ffd8a8]">moins que l’inflation : ils perdent un peu de valeur</div>}</div>
          )}
          <BandRate key={`i${starts}`} label="Inflation" help={HELP.inflation} value={inflation} onChange={(v) => save({ inflation: v })}>
            {(rate !== RETIREMENT_DEFAULTS.rate || inflation !== RETIREMENT_DEFAULTS.inflation) && <button type="button" onClick={() => { save({ rate: undefined, rateLow: undefined, rateHigh: undefined, inflation: undefined }); setStarts((n) => n + 1); }} className="text-[12.5px] font-medium text-white underline">Revenir aux taux de départ</button>}
          </BandRate>
        </div>
      </section>
      <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0 ${askFirst ? '' : 'min-[1800px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'}`}>
        {!askFirst && <div className="col-span-full grid min-[1800px]:col-span-1">{curve}</div>}
        {/* Wide window: the two short cards one above the other, beside the curve. */}
        <div className={askFirst ? 'contents' : 'contents min-[1800px]:flex min-[1800px]:flex-col min-[1800px]:gap-4 min-[1800px]:[&>*]:flex-1'}>
        <DashCard label="Tes réponses">
          <DashTitle title="Toi" right={<Toggle on={answers} onClick={() => setAnswers((v) => !v)} />} />
          <div className="mt-1">
            {answers ? (
              <>
                <NumberField label="Ton âge" value={age} unit="ans" onChange={(v) => save({ age: v, ageYear: today.getFullYear() })} />
                <NumberField label="Tu voudrais partir à" value={p.leaveAge} unit="ans" onChange={(v) => save({ leaveAge: v })} />
                <NumberField label="Ta pension" hint={INFO} value={p.pension} unit="€ / mois" onChange={(v) => save({ pension: v })} />
                <NumberField label="Ce que tu voudrais" value={p.wanted} unit="€ / mois" onChange={(v) => save({ wanted: v })} />
                <NumberField label="Ton épargne doit durer" help={HELP.draw} value={draw} unit="ans" onChange={(v) => save({ drawYears: v ? Math.min(v, 60) : undefined })} />
                {age !== undefined && p.leaveAge !== undefined && p.leaveAge < age && <p role="alert" className="pt-2 text-[13px] text-accent-red">L’âge de départ est avant ton âge actuel.</p>}
              </>
            ) : (
              <>
                <Answer label="Ton âge" value={age ? plural(age, 'an') : '—'} />
                <Answer label="Tu voudrais partir à" value={p.leaveAge ? plural(p.leaveAge, 'an') : '—'} />
                <Answer label="Ta pension" value={p.pension !== undefined ? `${eur0(p.pension)} par mois` : '—'} />
                <Answer label="Ce que tu voudrais" value={p.wanted ? `${eur0(p.wanted)} par mois` : 'pas de but'} />
                <Answer label="Ton épargne doit durer" help={HELP.draw} value={r ? `${plural(draw, 'an')}, jusqu’à ${r.leaveAge + draw} ans` : plural(draw, 'an')} />
              </>
            )}
          </div>
        </DashCard>
        <DashCard label="Ce que ça suppose">
          <DashTitle title="Ton épargne pour la retraite" right={<Toggle on={supposed} onClick={() => setSupposed((v) => !v)} />} />
          <div className="mt-1">
            {supposed ? (
              <>
                <div role="group" aria-label="Tes comptes retraite" className="border-b-[1.5px] border-line-soft py-2">
                  <div className="text-[14px] text-ink">Quels comptes sont pour ta retraite ?</div>
                  <div className="mt-2 grid gap-x-6 gap-y-1 lg:grid-cols-2">
                    {accounts.map((a) => (
                      <label key={a.id} className="num flex cursor-pointer items-center gap-2 rounded-lg py-1 text-[14px] text-ink">
                        <input type="checkbox" checked={a.on} onChange={(e) => pick(a.id, e.target.checked)} className="h-[18px] w-[18px] accent-brand" />{a.name}<span className={`ml-auto ${a.on ? 'font-medium text-ink' : 'text-ink-muted'}`}>{eur0(a.value)}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <NumberField label="Tu mets pour ta retraite" value={p.monthly} unit="€ / mois" onChange={(v) => save({ monthly: v })} />
              </>
            ) : (
              <>
                <Answer label="Déjà de côté" value={eur0(parts.livrets + parts.invested)} />
                <Answer label="Tes comptes retraite" value={counted.length ? counted.map((a) => a.name).join(', ') : 'aucun compte choisi'} />
                <Answer label="Tu mets pour ta retraite" value={p.monthly === undefined ? 'à remplir' : `${eur0(monthly)} par mois`} />
              </>
            )}
          </div>
        </DashCard>
        </div>
      </div>
      {askFirst && curve}
      <p className="text-[12.5px] text-ink-muted">Un ordre de grandeur, pas une promesse. En euros d’aujourd’hui, avant impôts et frais.</p>
    </>
  );
}
