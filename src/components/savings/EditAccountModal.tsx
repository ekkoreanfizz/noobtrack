import type { Dispatch, SetStateAction } from 'react';
import { eur0 } from '@/format';
import { Modal } from '@/components/ui';
import { livretRate, type appliedRates } from '@/rates';
import { LIVRET_JEUNE_CEILING, PEL_CEILING, pelEnd, pelRate } from '@/savingsRules';

export type EditForm = { id: string | null; presetKey: string; name: string; rate: string; ceiling: string; balance: string; openedOn: string };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`; };
const pct = (v: number) => String(+v.toFixed(2)).replace('.', ',');

/** Window to add a livret or change one (name, balance, rate and ceiling, or the rules of the State-set ones). */
export default function EditAccountModal({ edit, setEdit, error, setError, freePresets, pickPreset, official, rates, todayIso, onSubmit }: {
  edit: EditForm | null; setEdit: Dispatch<SetStateAction<EditForm | null>>; error: string | null; setError: (e: string | null) => void;
  freePresets: { key: string; name: string }[]; pickPreset: (key: string) => void;
  official: { rate: number; ceiling: number } | undefined; rates: ReturnType<typeof appliedRates>; todayIso: string; onSubmit: () => void;
}) {
  return (
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Modifier le livret' : 'Ajouter un livret'} maxWidth="max-w-md">
        {edit && (
          <div className="flex flex-col gap-3.5">
            {!edit.id && (
              <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Type</span>
                <select value={edit.presetKey} onChange={(e) => pickPreset(e.target.value)} className="input-base w-full">
                  {freePresets.map((pr) => <option key={pr.key} value={pr.key}>{pr.name}</option>)}
                  <option value="">Autre (compte à terme, livret bancaire…)</option>
                </select></label>
            )}
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Nom</span>
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex. Livret Boursobank" className="input-base w-full" /></label>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">{edit.id ? 'Solde (€)' : 'Solde actuel (€)'}</span>
              <input inputMode="decimal" value={edit.balance} onChange={(e) => setEdit({ ...edit, balance: e.target.value })} placeholder="0" className="input-base num w-full text-right" />
              {edit.id && <span className="mt-1 block text-xs text-ink-muted">Pour un versement ou un retrait, utilise plutôt « Verser » / « Retirer » : il sera dans les mouvements.</span>}</label>
            {official ? (
              <div>
                <span className="mb-1.5 block text-[12.5px] text-ink-muted">Fixés par l’État</span>
                <div className="num flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg-base px-3 py-2.5 text-sm text-ink">
                  <span>Taux {pct(official.rate)} % · plafond {eur0(official.ceiling)}</span>
                  <span className="text-xs text-ink-muted">depuis le {longDate((official as unknown as { since?: string }).since ?? todayIso)}</span>
                </div>
                <span className="mt-1 block text-xs text-ink-muted">Mis à jour avec le fichier des taux officiels (Réglages).</span>
              </div>
            ) : edit.presetKey === 'pel' ? (
              <div>
                <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Date d’ouverture du PEL</span>
                  <input type="date" value={edit.openedOn} max={todayIso} onChange={(e) => { setError(null); setEdit({ ...edit, openedOn: e.target.value }); }} className="input-base w-full" /></label>
                <div className="num mt-2 rounded-lg border border-line bg-bg-base px-3 py-2.5 text-sm text-ink">
                  {pelRate(edit.openedOn) !== undefined
                    ? <>Taux {pct(pelRate(edit.openedOn)!)} % brut, garanti jusqu’à la fin du plan · plafond {eur0(PEL_CEILING)}{pelEnd(edit.openedOn) ? ` · fermé automatiquement le ${longDate(pelEnd(edit.openedOn)!)}` : ''}</>
                    : <>Le taux dépend de la date d’ouverture · plafond {eur0(PEL_CEILING)}</>}
                </div>
              </div>
            ) : edit.presetKey === 'livretJeune' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Taux de ta banque (%)</span>
                  <input inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
                <div><span className="mb-1.5 block text-[12.5px] text-ink-muted">Plafond (fixé par la loi)</span>
                  <div className="num rounded-lg border border-line bg-bg-base px-3 py-2.5 text-right text-sm text-ink">{eur0(LIVRET_JEUNE_CEILING)}</div></div>
                <p className="col-span-2 text-xs text-ink-muted">Chaque banque fixe son taux, jamais sous celui du Livret A ({pct(livretRate(rates, 'livretA')?.rate ?? 0)} %).</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Taux net (%)</span>
                    <input inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} placeholder="0" className="input-base num w-full text-right" /></label>
                  <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Plafond (€)</span>
                    <input inputMode="decimal" value={edit.ceiling} onChange={(e) => setEdit({ ...edit, ceiling: e.target.value })} placeholder="Aucun" className="input-base num w-full text-right" /></label>
                </div>
                <p className="text-xs text-ink-muted">Mets le taux net annoncé par ta banque.</p>
              </>
            )}
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setEdit(null)} className="btn-ghost">Annuler</button>
              <button onClick={onSubmit} className="btn-primary">{edit.id ? 'Enregistrer' : 'Ajouter le livret'}</button>
            </div>
          </div>
        )}
      </Modal>
  );
}
