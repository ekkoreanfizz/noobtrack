import { useState, type ReactNode } from 'react';
import type { TaxProfile } from '@/types';
import { eur0 } from '@/format';
import Help from '@/components/tax/Help';
import { CARE_CAP, type CreditsResult } from '@/taxCredits';

type Field = 'homeHelp' | 'childcare' | 'union';

/** « Aide à domicile, garde, syndicat »: what the tax office gives back, even without any tax to pay. */
export default function Credits({ prof, save, r, kids, couple, employee }: {
  prof: TaxProfile; save: (patch: Partial<TaxProfile>) => void; r: CreditsResult; /** Children of the household. */ kids: number; couple: boolean; employee: boolean;
}) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries((['homeHelp', 'childcare', 'union'] as const).map((k) => [k, prof[k] === undefined ? '' : String(prof[k]).replace('.', ',')])));
  const write = (k: Field, v: string) => {
    const c = v.replace(/[^\d.,\s]/g, ''), n = Number(c.replace(/\s/g, '').replace(',', '.'));
    setText((t) => ({ ...t, [k]: c })); save({ [k]: c.trim() === '' || Number.isNaN(n) ? undefined : n });
  };
  const over = (k: Field, cap: number) => (prof[k] ?? 0) > cap + 0.5;
  const row = (k: Field, label: string, help: string, note: string, extra?: ReactNode) => (
    <div className="min-w-0">
      <div className="mb-1 text-[13.5px] text-ink">{label}<Help text={help} /></div>
      <div className="relative">
        <input inputMode="decimal" value={text[k]} onChange={(e) => write(k, e.target.value)} placeholder="0" aria-label={`Montant payé : ${label}`} className="input-base num w-full pr-20 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€ par an</span>
      </div>
      <div className="num mt-1 text-xs text-ink-muted">{note}</div>
      {extra}
    </div>
  );
  const upTo = (rate: string, k: Field, cap: number, more = '') => `${rate}\u00a0% rendus, jusqu’à ${eur0(cap)} payés${more}${over(k, cap) ? ' : le reste ne compte pas' : ''}`;
  return (
    <div className="col-span-full rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-medium text-ink">Aide à domicile, garde d’enfant, syndicat<Help text="Ce sont des crédits d’impôt : si tu paies moins d’impôt que ce qu’ils te donnent, les impôts te versent la différence." /></div>
      <div className="mt-0.5 text-[12.5px] text-ink-muted">Les impôts t’en rendent une partie, même si tu n’as pas d’impôt à payer.</div>
      <div className={`mt-3 grid grid-cols-1 gap-5 ${employee ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      {row('homeHelp', 'Aide à domicile', 'Ménage, jardin, garde chez toi, cours… Le total payé dans l’année, cotisations comprises, moins les aides reçues. Limites plus basses pour le jardin (5 000 €), l’informatique (3 000 €) et le petit bricolage (500 €) ; plus hautes la première année où tu emploies quelqu’un directement, ou en cas d’invalidité. Avec l’avance immédiate, tu as déjà reçu l’argent : laisse vide.', upTo('50', 'homeHelp', r.homeCap))}
      {row('childcare', 'Garde des moins de 6 ans', 'Crèche, assistante maternelle, centre de loisirs, hors de chez toi. Enfants de moins de 6 ans au 1er janvier. Retire les repas et les aides de la CAF ou de ton employeur. En garde alternée, la limite est divisée par deux.',
        kids > 0 ? upTo('50', 'childcare', CARE_CAP * r.under6, r.under6 > 1 ? ` (${r.under6} enfants)` : '') : 'Indique d’abord tes enfants à charge dans « Ton foyer »',
        kids > 1 && (
        <label className="mt-2 flex items-center justify-between gap-3 text-[12.5px] text-ink-muted">Combien ont moins de 6 ans ?
          <select value={r.under6} onChange={(e) => save({ under6: Number(e.target.value) })} aria-label="Enfants de moins de 6 ans" className="input-base num w-20">{Array.from({ length: kids }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        ))}
      {employee && row('union', 'Cotisation syndicale', `Le montant de ton reçu. La limite est de 1 % du salaire de la personne syndiquée.${couple ? ' Pas pour celui de vous deux qui déclare ses frais réels.' : ''}`,
        r.unionInCosts ? 'Avec les frais réels, ajoute-la plutôt dans « Autres frais »' : upTo('66', 'union', r.unionCap))}
      </div>
      {r.capped && <p className="num mt-2 text-xs text-ink">La loi limite l’aide à domicile et la garde à {eur0(10000)} rendus par an, à elles deux.</p>}
      <div className="pt-3"><div className="num flex justify-between border-t border-line pt-3 text-[13.5px]"><span className="text-ink-muted">Rendu par les impôts</span><span className="font-medium text-ink">{eur0(r.total)}</span></div></div>
    </div>
  );
}
