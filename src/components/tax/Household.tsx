import { useState } from 'react';
import type { ProfessionalStatus, TaxProfile } from '@/types';
import { eur0, fr } from '@/format';
import { householdParts, type Household as HouseholdKind } from '@/tax';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import Help from '@/components/tax/Help';

const STATUSES: { value: ProfessionalStatus; label: string; help: string }[] = [
  { value: 'salarie', label: 'Salarié', help: 'Salaires : abattement automatique de 10 % (ou frais réels).' },
  { value: 'micro_bnc', label: 'Micro-BNC', help: 'Professions libérales en micro-entreprise : abattement forfaitaire de 34 %.' },
  { value: 'micro_bic', label: 'Micro-BIC', help: 'Vente de marchandises en micro-entreprise : abattement forfaitaire de 71 %.' },
  { value: 'reel_controlee', label: 'Réel', help: 'Bénéfice réel ou déclaration contrôlée : aucun abattement forfaitaire.' },
];
const seg = (on: boolean) => `whitespace-nowrap rounded-md px-1 py-1.5 text-center text-[13px] ${on ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`;
const num = (v: string) => Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0);

/** The household in plain words; shares typed before 1.9.5 are read back as a couple (2 or more) and children. */
export function readHousehold(p: TaxProfile): { couple: boolean; children: number; solo: boolean; parts: number; household: HouseholdKind; custom: boolean } {
  const old = p.parts ?? 1;
  const couple = p.couple ?? old >= 2;
  const extra = Math.max(0, old - (couple ? 2 : 1));
  const guessed = extra <= 1 ? Math.round(extra * 2) : Math.round(extra) + 1;
  const children = p.children ?? (p.couple === undefined ? guessed : 0);
  const solo = !couple && children > 0 && !!p.soloParent;
  const parts = p.customParts ?? householdParts(couple, children, solo);
  return { couple, children, solo, parts, household: { couple, soloParent: solo }, custom: p.customParts !== undefined };
}

/** « Ton foyer »: what is asked to work out the tax. */
export default function Household({ prof, save, income, setIncome, withheld, setWithheld, payFromBudget }: {
  prof: TaxProfile; save: (patch: Partial<TaxProfile>) => void; income: string; setIncome: (v: string) => void;
  withheld: string; setWithheld: (v: string) => void; payFromBudget: number;
}) {
  const h = readHousehold(prof);
  const status = prof.status ?? 'salarie';
  const [custom, setCustom] = useState(h.custom);
  const set = (patch: Partial<TaxProfile>) => {
    const next = { couple: h.couple, children: h.children, soloParent: h.solo, ...patch };
    save({ ...next, parts: prof.customParts ?? householdParts(next.couple, next.children, next.soloParent && !next.couple) });
  };
  const money = (label: string, value: string, onChange: (v: string) => void, placeholder: string) => (
    <div className="relative">
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} className="input-base num w-full pr-8 text-right text-base font-medium" />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">€</span>
    </div>
  );
  const cap = 'mb-1.5 block text-[12.5px] text-ink-muted';
  return (
    <section className={`${DASH_FRAME} px-5 py-5 sm:px-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold text-ink">Ton foyer</h2>
        <span className="num text-[13px] text-ink-muted">{fr(h.parts, h.parts % 1 ? (h.parts * 2) % 1 ? 2 : 1 : 0)} part{h.parts >= 2 ? 's' : ''} fiscale{h.parts >= 2 ? 's' : ''}</span>
      </div>
      <div className="mt-3 grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
        <div>
          <span className={cap}>Revenu net imposable de l’année<Help text="Le cumul « net imposable » de ta fiche de paie de décembre. En couple, additionne les deux." /></span>
          {money('Revenu net imposable de l’année', income, setIncome, 'Sur ta fiche de paie de décembre')}
          {!income && payFromBudget > 0 && (
            <span className="num mt-1 block text-xs text-ink-muted">D’après ton budget : {eur0(payFromBudget)} nets versés par an, en général un peu moins que le net imposable.{' '}
              <button type="button" onClick={() => setIncome(String(Math.round(payFromBudget)))} className="font-semibold text-brand hover:underline" title="Une première estimation, en attendant ta fiche de paie">Utiliser ce montant</button></span>
          )}
        </div>
        <div>
          <span className={cap}>Impôt déjà prélevé cette année<Help text="Le cumul « impôt sur le revenu prélevé à la source » de ta fiche de paie de décembre. Il sert à savoir s’il te restera un solde à payer." /></span>
          {money('Impôt déjà prélevé cette année', withheld, setWithheld, 'Même fiche de paie, facultatif')}
        </div>
        <div className="grid grid-cols-[1fr_1.3fr] gap-3">
          <div>
            <span className={cap}>Tu déclares</span>
            <div role="radiogroup" aria-label="Tu déclares" className="grid grid-cols-2 gap-1 rounded-lg bg-bg-hover p-1">
              <button role="radio" aria-checked={!h.couple} onClick={() => set({ couple: false })} className={seg(!h.couple)}>Seul</button>
              <button role="radio" aria-checked={h.couple} title="Mariés ou pacsés, une seule déclaration" onClick={() => set({ couple: true })} className={seg(h.couple)}>En couple</button>
            </div>
          </div>
          <div>
            <span className={cap}>Enfants à charge</span>
            <div role="radiogroup" aria-label="Enfants à charge" className="num grid grid-cols-6 gap-1 rounded-lg bg-bg-hover p-1">
              {[0, 1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={h.children === n} onClick={() => set({ children: n })} className={seg(h.children === n)}>{n}</button>)}
            </div>
          </div>
        </div>
        <div>
          <span className={cap}>Tes revenus<Help text="Le type de revenus décide de l’abattement appliqué avant le calcul de l’impôt." /></span>
          <div role="radiogroup" aria-label="Tes revenus" className="grid grid-cols-4 gap-1 rounded-lg bg-bg-hover p-1">
            {STATUSES.map((s) => <button key={s.value} role="radio" aria-checked={status === s.value} title={s.help} onClick={() => save({ status: s.value })} className={seg(status === s.value)}>{s.label}</button>)}
          </div>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-muted">
        {!h.couple && h.children > 0 && (
          <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={h.solo} onChange={(e) => set({ soloParent: e.target.checked })} className="h-4 w-4 accent-brand" /> Je vis seul avec {h.children > 1 ? 'mes enfants' : 'mon enfant'} (une demi-part de plus)</label>
        )}
        {!custom ? <button onClick={() => setCustom(true)} className="font-semibold text-brand hover:underline">Garde alternée, invalidité… : saisir mes parts</button> : (
          <label className="flex items-center gap-2">Nombre de parts
            <input inputMode="decimal" aria-label="Nombre de parts" defaultValue={prof.customParts ? String(prof.customParts).replace('.', ',') : ''} placeholder={fr(h.parts, 1)}
              onChange={(e) => { const n = num(e.target.value); save({ customParts: n >= 1 ? n : undefined }); }} className="input-base num w-20 text-right" />
            <button onClick={() => { setCustom(false); save({ customParts: undefined }); }} className="font-semibold text-brand hover:underline">Annuler</button>
          </label>
        )}
      </div>
    </section>
  );
}
