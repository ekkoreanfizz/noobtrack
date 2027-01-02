import { useState } from 'react';
import type { ProfessionalStatus, TaxProfile } from '@/types';
import { eur0, fr } from '@/format';
import { householdParts } from '@/tax';
import { readHousehold } from '@/household';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import type { rightRate } from '@/withheld';
import Help from '@/components/tax/Help';

const STATUSES: { value: ProfessionalStatus; label: string; help: string }[] = [
  { value: 'salarie', label: 'Salarié', help: 'Salaires : abattement automatique de 10 % (ou frais réels).' },
  { value: 'micro_bnc', label: 'Micro-BNC', help: 'Professions libérales en micro-entreprise : abattement forfaitaire de 34 %.' },
  { value: 'micro_bic', label: 'Micro-BIC', help: 'Vente de marchandises en micro-entreprise : abattement forfaitaire de 71 %.' },
  { value: 'reel_controlee', label: 'Réel', help: 'Bénéfice réel ou déclaration contrôlée : aucun abattement forfaitaire.' },
];
const seg = (on: boolean) => `whitespace-nowrap rounded-md px-1 py-1.5 text-center text-[13px] ${on ? 'bg-bg-card font-medium text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`;
const num = (v: string) => Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0);

/** Under this, a year's income looks like a single pay slip. */
const ONE_MONTH = 6000;

/** « Ton foyer »: what is asked to work out the tax. */
export default function Household({ prof, save, income, setIncome, right, payFromBudget, half }: {
  prof: TaxProfile; save: (patch: Partial<TaxProfile>) => void; income: string; setIncome: (v: string) => void;
  /** The rate that would take just the year's tax. */
  right: ReturnType<typeof rightRate>; payFromBudget: number;
  /** Beside another card (always, on a wide window): the choices go one under the other, their words need the room. */
  half?: boolean;
}) {
  const h = readHousehold(prof);
  const status = prof.status ?? 'salarie';
  const [custom, setCustom] = useState(h.custom);
  // Two people often have two rates: their amounts add up, their rates do not.
  const [byMonth, setByMonth] = useState(prof.withheldMonthly !== undefined || (h.couple && prof.withheldRate === undefined));
  const [taken, setTaken] = useState(String(prof.withheldMonthly ?? prof.withheldRate ?? '').replace('.', ','));
  const saveTaken = (v: string, month: boolean) => {
    const c = v.replace(/[^\d.,\s]/g, ''), n = c.trim() === '' ? undefined : month ? num(c) : Math.min(100, num(c));
    setTaken(c); save({ withheldMonthly: month ? n : undefined, withheldRate: month ? undefined : n });
  };
  const [perMonth, setPerMonth] = useState(false);
  const [monthText, setMonthText] = useState('');
  // Typed by the month, kept by the year.
  const typeMonth = (v: string) => { const c = v.replace(/[^\d.,\s]/g, ''); setMonthText(c); setIncome(c.trim() === '' ? '' : String(Math.round(num(c) * 12))); };
  const set = (patch: Partial<TaxProfile>) => {
    const next = { couple: h.couple, children: h.children, soloParent: h.solo, ...patch };
    save({ ...next, parts: prof.customParts ?? householdParts(next.couple, next.children, next.soloParent && !next.couple) });
  };
  const cap = 'mb-2 block text-[12.5px] text-ink-muted';
  return (
    <section className={`${DASH_FRAME} p-6 ${half ? '' : 'col-span-full min-[1800px]:col-span-1'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
        <h2 className="text-[15px] font-semibold text-ink">Ton foyer</h2>
        <span className="num text-[13px] text-ink-muted">{fr(h.parts, h.parts % 1 ? (h.parts * 2) % 1 ? 2 : 1 : 0)} part{h.parts >= 2 ? 's' : ''} fiscale{h.parts >= 2 ? 's' : ''}</span>
      </div>
      <div className="mt-3 grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
        <div className={half ? 'col-span-full' : 'min-[1800px]:col-span-full'}>
          <span className={cap}>Ton salaire net imposable<Help text="La ligne « net imposable » de ta fiche de paie, un peu plus haute que le net versé. Le plus juste : le total de l’année, sur la fiche de décembre, primes comprises. En couple, additionne les deux." /></span>
          <div className="flex gap-2">
            <input inputMode="decimal" value={perMonth ? monthText : income} onChange={(e) => (perMonth ? typeMonth(e.target.value) : setIncome(e.target.value))} placeholder={perMonth ? 'ex. 2 500' : 'ex. 30 000'} aria-label="Revenu net imposable de l’année" className="input-base num w-full min-w-0 flex-1 text-right text-base font-medium" />
            <div role="radiogroup" aria-label="Revenu par an ou par mois" className="flex shrink-0 gap-1 rounded-lg bg-bg-hover p-1">
              <button role="radio" aria-label="Revenu par an" title="Le total de l’année" aria-checked={!perMonth} onClick={() => setPerMonth(false)} className={`${seg(!perMonth)} px-2`}>€/an</button>
              <button role="radio" aria-label="Revenu par mois" title="Une fiche de paie, comptée 12 fois" aria-checked={perMonth} onClick={() => { setPerMonth(true); setMonthText(num(income) ? String(Math.round(num(income) / 12)) : ''); }} className={`${seg(perMonth)} px-2`}>€/mois</button>
            </div>
          </div>
          {perMonth && num(income) > 0 && <span className="num mt-1 block text-xs text-ink-muted">Soit {eur0(num(income))} sur 12 mois. Avec une prime ou un 13ᵉ mois, mets plutôt le total de l’année.</span>}
          {!perMonth && num(income) > 0 && num(income) < ONE_MONTH && (
            <span className="num mt-1 block text-xs text-ink">{eur0(num(income))} pour toute l’année ?{' '}
              <button type="button" onClick={() => { setPerMonth(true); typeMonth(income); }} className="font-medium text-brand hover:underline">Non, c’est par mois</button></span>
          )}
          {!income && payFromBudget > 0 && (
            <span className="num mt-1 block text-xs text-ink-muted">D’après ton budget : {eur0(payFromBudget)} nets versés par an, en général un peu moins que le net imposable.{' '}
              <button type="button" onClick={() => setIncome(String(Math.round(payFromBudget)))} className="font-medium text-brand hover:underline" title="Une première estimation, en attendant ta fiche de paie">Utiliser ce montant</button></span>
          )}
        </div>
        {status === 'salarie' && (
          <div className={half ? 'col-span-full' : 'min-[1800px]:col-span-full'}>
            <span className={cap}>Impôt pris sur ta fiche de paie<Help text="N’importe quelle fiche de paie de l’année, ligne « impôt sur le revenu prélevé à la source » : le taux, ou le montant du mois. En couple, additionne les deux montants." /></span>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <input id="tax-taken" inputMode="decimal" value={taken} onChange={(e) => saveTaken(e.target.value, byMonth)} placeholder={byMonth ? 'ex. 150' : 'ex. 5,6'} aria-label="Impôt pris sur ta fiche de paie" className="input-base num w-full text-right text-base font-medium" />
              </div>
              <div role="radiogroup" aria-label="Taux ou montant" className="flex shrink-0 gap-1 rounded-lg bg-bg-hover p-1">
                <button role="radio" aria-label="Taux" title="Le taux, en %" aria-checked={!byMonth} onClick={() => { setByMonth(false); if (byMonth) saveTaken('', false); }} className={`${seg(!byMonth)} px-2.5`}>%</button>
                <button role="radio" aria-label="Par mois" title="Le montant pris sur une fiche de paie" aria-checked={byMonth} onClick={() => { setByMonth(true); if (!byMonth) saveTaken('', true); }} className={`${seg(byMonth)} px-2`}>€/mois</button>
              </div>
            </div>
            {right && <span className="num mt-1 block text-xs text-ink-muted">{right.off
              ? `Le taux juste serait d’environ ${fr(right.rate, 1)}\u00a0%. Si ton revenu a changé, tu peux le corriger sur impots.gouv.fr, « Gérer mon prélèvement à la source ».`
              : `D’après ce calcul, le taux juste est d’environ ${fr(right.rate, 1)}\u00a0%.`}</span>}
          </div>
        )}
        <div className={`grid grid-cols-[1fr_1.3fr] gap-3 ${half ? 'col-span-full' : 'min-[1800px]:col-span-full'}`}>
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
        <div className={half ? 'col-span-full' : 'min-[1800px]:col-span-full'}>
          <span className={cap}>Tes revenus<Help text="Le type de revenus décide de l’abattement appliqué avant le calcul de l’impôt." /></span>
          <div role="radiogroup" aria-label="Tes revenus" className="grid grid-cols-4 gap-1 rounded-lg bg-bg-hover p-1">
            {STATUSES.map((s) => <button key={s.value} role="radio" aria-checked={status === s.value} title={s.help} onClick={() => save({ status: s.value })} className={seg(status === s.value)}>{s.label}</button>)}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted">
        {!h.couple && h.children > 0 && (
          <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={h.solo} onChange={(e) => set({ soloParent: e.target.checked })} className="h-4 w-4 accent-brand" /> Je vis seul avec {h.children > 1 ? 'mes enfants' : 'mon enfant'} (une demi-part de plus)</label>
        )}
        {!custom ? <button onClick={() => setCustom(true)} className="font-medium text-brand hover:underline">Garde alternée, invalidité… : saisir mes parts</button> : (
          <label className="flex items-center gap-2">Nombre de parts
            <input inputMode="decimal" aria-label="Nombre de parts" defaultValue={prof.customParts ? String(prof.customParts).replace('.', ',') : ''} placeholder={fr(h.parts, 1)}
              onChange={(e) => { const n = num(e.target.value); save({ customParts: n >= 1 ? n : undefined }); }} className="input-base num w-20 text-right" />
            <button onClick={() => { setCustom(false); save({ customParts: undefined }); }} className="font-medium text-brand hover:underline">Annuler</button>
          </label>
        )}
      </div>
    </section>
  );
}
