import { useState } from 'react';
import type { AppState, EstatePlan } from '@/types';
import { ESTATE_CHECKED, estateOf, HEIRS } from '@/estate';
import { eur0 } from '@/format';
import { BAND_CLASS } from '@/components/market/SessionBand';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';
import { Answer, Choice, NumberField } from '@/components/future/fields';

const COUPLE = { non: 'seul·e ou en concubinage', marie: 'marié·e', pacse: 'pacsé·e' } as const;
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const link = 'font-semibold text-brand hover:underline';

/** Tab « Transmission »: who would receive what, and the inheritance tax if it happened today. */
export default function EstateTab({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const p = state.estate ?? {};
  const e = estateOf(state);
  const asked = !!p.heirs && !!p.couple;
  const [edit, setEdit] = useState(!asked);
  const save = (patch: Partial<EstatePlan>) => set((s) => ({ ...s, estate: { ...s.estate, ...patch } }));
  const h = p.heirs ? HEIRS[p.heirs] : null;
  const count = Math.max(1, p.count ?? 1);
  const who = h ? (count > 1 ? h.many : h.one) : '';
  const partner = p.couple === 'marie' ? 'conjoint' : 'partenaire';
  const received = e ? e.perHeir + e.insuredPerHeir - e.taxPerHeir - e.insuredTaxPerHeir : 0;
  return (
    <>
      <section aria-label="Transmission" className={`${BAND_CLASS} grid gap-7 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]`}>
        <div>
          <div className="text-[13px] text-[#e9dccd]">Impôt à payer par tes héritiers, si c’était aujourd’hui</div>
          <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]">{e ? eur0(e.tax) : '—'}</div>
          {e ? <div className="num text-[13px] text-[#e9dccd]">{e.tax > 0 ? `en tout, pour ${count} ${who}` : e.room > 0 && p.heirs === 'enfant' ? `tu peux encore transmettre ${eur0(e.room)} de plus sans impôt` : 'rien à payer'}</div>
            : <p className="mt-1 text-[13px] text-[#e9dccd]">{asked ? 'Marié sans enfant : la part de ton conjoint dépend de tes parents. L’appli ne calcule pas ce cas, un notaire te répondra.' : 'Réponds aux questions juste en dessous.'}</p>}
        </div>
        {e && (
          <div className="num grid content-start gap-2.5 sm:grid-cols-3">
            {(p.couple !== 'non') && <div className={box} title={p.couple === 'marie' ? 'Un quart en pleine propriété. Si tous les enfants sont du couple, ton conjoint peut préférer garder l’usage de tout (usufruit) : l’impôt des enfants change alors.' : 'Sans testament, un partenaire de Pacs ne reçoit rien de la succession.'}>
              <div className="text-xs text-[#e9dccd]">Ton {partner}</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(e.spouse + e.insuredSpouse)}</div><div className="text-xs text-[#e9dccd]">sans impôt</div></div>}
            <div className={box}><div className="text-xs text-[#e9dccd]">{count > 1 ? `Chacun des ${count} ${who}` : `Ton ${who}`}</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(received)}</div><div className="text-xs text-[#e9dccd]">impôt déduit</div></div>
            <div className={box} title="Assurance vie et PER : hors succession, avec leurs propres règles"><div className="text-xs text-[#e9dccd]">Assurance vie et PER</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(e.insured)}</div><div className="text-xs text-[#e9dccd]">à part de la succession</div></div>
          </div>
        )}
      </section>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <DashCard label="Ta situation">
          <DashTitle title="Ta situation" right={asked && <button type="button" aria-expanded={edit} onClick={() => setEdit((v) => !v)} className={`text-[13px] ${link}`}>{edit ? 'Terminé' : 'Modifier'}</button>} />
          <div className="mt-1">
            {edit ? (
              <>
                <Choice label="Tu es" value={p.couple} onPick={(v) => save({ couple: v })} options={[{ id: 'non', label: 'Seul·e ou en concubinage' }, { id: 'marie', label: 'Marié·e' }, { id: 'pacse', label: 'Pacsé·e' }]} />
                <Choice label="Tes héritiers" value={p.heirs} onPick={(v) => save({ heirs: v })} options={[{ id: 'enfant', label: 'Enfants' }, { id: 'frere', label: 'Frères et sœurs' }, { id: 'neveu', label: 'Neveux et nièces' }, { id: 'autre', label: 'Autre' }]} />
                {p.heirs && <Choice label="Combien" value={count} onPick={(v) => save({ count: v })} options={[1, 2, 3, 4, 5].map((n) => ({ id: n, label: String(n) }))} />}
                {p.couple && p.couple !== 'non' && <>
                  <NumberField label="Ta part du patrimoine" hint="le reste est à l’autre moitié du couple" value={p.share ?? 50} unit="%" onChange={(v) => save({ share: v === undefined ? undefined : Math.min(100, v) })} />
                  <Choice label="Assurance vie et PER reviennent à" value={p.insured ?? 'conjoint'} onPick={(v) => save({ insured: v })} options={[{ id: 'conjoint', label: `Ton ${partner}` }, { id: 'heritiers', label: 'Tes héritiers' }]} />
                </>}
              </>
            ) : (
              <>
                <Answer label="Tu es" value={COUPLE[p.couple!]} />
                <Answer label="Tes héritiers" value={`${count} ${who}`} />
                {p.couple !== 'non' && <><Answer label="Ta part du patrimoine" value={`${p.share ?? 50}\u00a0%`} /><Answer label="Assurance vie et PER" value={(p.insured ?? 'conjoint') === 'conjoint' ? `à ton ${partner}` : 'à tes héritiers'} /></>}
              </>
            )}
          </div>
        </DashCard>
        <DashCard label="Le calcul">
          <DashTitle title="Le calcul" />
          {e && h ? (
            <div className="mt-1">
              <Answer label="Ton patrimoine, hors assurance vie et PER" hint="crédits déjà retirés" value={eur0(e.own)} />
              <Answer label={count > 1 ? 'Part de chacun' : 'Sa part'} value={eur0(e.perHeir)} />
              <Answer label="Sans impôt, par personne" value={eur0(e.allowance)} />
              <Answer label="Impôt sur cette part" value={eur0(e.taxPerHeir)} />
              {e.insuredPerHeir > 0 && <Answer label="Assurance vie et PER, par personne" hint="sans impôt jusqu’à 152 500 € si tout a été versé avant tes 70 ans" value={`${eur0(e.insuredPerHeir)} · impôt ${eur0(e.insuredTaxPerHeir)}`} />}
            </div>
          ) : <p className="mt-3 text-sm text-ink-muted">Le détail s’affichera ici, étape par étape.</p>}
        </DashCard>
      </div>
      <p className="text-[12.5px] text-ink-muted">
        Estimation simple, règles lues en {ESTATE_CHECKED} sur <a className={link} href="https://www.service-public.gouv.fr/particuliers/vosdroits/F35794" target="_blank" rel="noreferrer">service-public.gouv.fr</a>. Ne sont pas comptés : les donations déjà faites, un testament, les meubles, la réduction de 20 % sur la résidence principale quand un proche y vit, et les frais de notaire. Un PER ouvert dans une banque sans assurance suit les règles de la succession. Pour décider, vois un notaire.
      </p>
    </>
  );
}
