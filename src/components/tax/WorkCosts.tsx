import { useState } from 'react';
import type { RealCosts } from '@/types';
import { eur0 } from '@/format';
import { MAX_KM, type RealCostsResult } from '@/workCosts';
import Help from '@/components/tax/Help';
import { Saved } from '@/components/tax/Lever';

type Field = 'km' | 'days' | 'other' | 'paidBack' | 'salary';

/** « Trajets et frais réels »: what going to work costs, against the automatic 10 %. */
export default function WorkCosts({ value, onChange, r, couple, save }: {
  value?: RealCosts; onChange: (v: RealCosts) => void; r: RealCostsResult; couple: boolean; /** Tax taken off. */ save: number;
}) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(value ?? {}).map(([k, v]) => [k, String(v).replace('.', ',')])));
  const write = (k: Field, v: string) => {
    const c = v.replace(/[^\d.,\s]/g, ''), n = Number(c.replace(/\s/g, '').replace(',', '.'));
    setText((t) => ({ ...t, [k]: c })); onChange({ ...value, [k]: c.trim() === '' || Number.isNaN(n) ? undefined : k === 'days' ? Math.min(366, n) : n });
  };
  const field = (k: Field, label: string, placeholder: string, help?: string) => (
    <label className="block min-w-0"><span className="mb-1 block text-[12.5px] text-ink-muted">{label}{help && <Help text={help} />}</span>
      <input inputMode="decimal" value={text[k] ?? ''} onChange={(e) => write(k, e.target.value)} placeholder={placeholder} aria-label={label} className="input-base num w-full text-right" /></label>
  );
  const far = (value?.km ?? 0) > MAX_KM, noCar = r.kmYear > 0 && !value?.cv;
  return (
    <div className="flex flex-col rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-medium text-ink">Trajets et frais réels<Help text="Les impôts déduisent 10 % de ton salaire pour tes frais de travail. Si tes vrais frais dépassent ces 10 %, tu peux les déclarer à la place. Garde les justificatifs 3 ans." /></div>
      <div className="mt-0.5 text-[12.5px] text-ink-muted">À déclarer à la place des 10{'\u00a0'}% automatiques, s’ils sont plus élevés.</div>
      <div className="mt-3 grid grid-cols-3 items-end gap-3">
        {field('km', 'Km, aller simple', 'ex. 18')}
        {field('days', 'Jours par an', 'ex. 210', 'Les jours où tu vas vraiment au travail en voiture : sans les congés ni le télétravail. Un aller-retour par jour.')}
        <label className="block min-w-0"><span className="mb-1 block text-[12.5px] text-ink-muted">Ta voiture<Help text="Les chevaux fiscaux, case P.6 de la carte grise. Le barème officiel comprend l’essence, l’entretien, l’assurance et le loyer d’un leasing." /></span>
          <select value={value?.cv ?? ''} onChange={(e) => onChange({ ...value, cv: Number(e.target.value) || undefined })} aria-label="Chevaux fiscaux" className="input-base num w-full">
            <option value="">Chevaux</option>{[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n === 3 ? '3 CV ou moins' : n === 7 ? '7 CV ou plus' : `${n} CV`}</option>)}
          </select></label>
      </div>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-muted"><input type="checkbox" checked={!!value?.electric} onChange={(e) => onChange({ ...value, electric: e.target.checked || undefined })} className="h-4 w-4 accent-brand" /> Voiture 100{'\u00a0'}% électrique</label>
      <div className={`mt-3 grid items-end gap-3 ${couple ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {field('other', 'Autres frais, € par an', '0', 'Péages et parking du travail, tenue obligatoire, matériel, et pour les repas seulement ce qui dépasse le prix d’un repas pris chez toi.')}
        {field('paidBack', 'Remboursé, € par an', '0', 'Ce que ton employeur t’a remboursé pour ces frais, trajets compris. Avec les frais réels, ces sommes s’ajoutent à ton salaire imposable.')}
        {couple && field('salary', 'Ton salaire à toi, € par an', 'net imposable', 'Dans un couple, chacun choisit pour soi : l’autre garde ses 10 %.')}
      </div>
      {far && <p className="mt-2 text-xs text-ink-muted">Seuls les {MAX_KM} premiers km comptent, sauf raison particulière à expliquer aux impôts.</p>}
      {r.ready ? (
        <p className="num mt-3 rounded-lg border border-line bg-bg-card p-3 text-[13px] text-ink">
          {r.better ? <><b className="font-medium">Déclare tes frais réels.</b> Ils font {eur0(r.net)}, contre {eur0(r.auto)} automatiques.</>
            : <><b className="font-medium">Garde les 10{'\u00a0'}%.</b> Tes frais font {eur0(r.net)}, les 10{'\u00a0'}% t’en donnent déjà {eur0(r.auto)}.</>}
        </p>
      ) : (noCar || r.needSalary) && <p className="mt-3 text-xs text-ink-muted">{noCar ? 'Choisis les chevaux fiscaux de ta voiture pour comparer.' : 'Indique ton salaire à toi pour comparer.'}</p>}
      <Saved save={save} none={r.ready && !r.better ? 'Rien à gagner avec les frais réels cette année.' : undefined} />
    </div>
  );
}
