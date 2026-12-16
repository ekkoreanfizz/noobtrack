import { useState } from 'react';
import type { Valuable, ValuableCategory } from '@/types';
import { DecimalInput, Modal } from '@/components/ui';
import { VALUABLE_CATEGORIES, lastEstimate, qty, unitValue } from '@/valuables';
import { isoLocal } from '@/format';

const lbl = 'mb-1.5 block text-[12.5px] text-ink-muted';
const num = (v: string) => Math.max(0, Number(v) || 0);
const todayIso = () => isoLocal();

/** Adding or changing an object: name, category, purchase (month, price), estimated value and its date. */
export default function ValuableForm({ initial, onClose, onSave }: {
  initial: Valuable | null; onClose: () => void;
  onSave: (v: { name: string; category: ValuableCategory; purchaseDate?: string; purchasePrice: number; quantity: number; value: number; valueDate: string }) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<ValuableCategory>(initial?.category ?? 'Collection');
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? '');
  const [price, setPrice] = useState(initial?.purchasePrice ? String(initial.purchasePrice) : '');
  const [value, setValue] = useState(initial ? String(unitValue(initial)) : '');
  const [quantity, setQuantity] = useState(initial ? String(qty(initial)) : '1');
  const n = Math.max(1, Math.round(Number(quantity) || 1));
  const per = n > 1 ? ' à l’unité' : '';
  const [valueDate, setValueDate] = useState(initial ? lastEstimate(initial)?.date ?? todayIso() : todayIso());
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!name.trim()) { setError('Donne un nom à l’objet.'); return; }
    if (!(num(value) > 0)) { setError('Indique sa valeur estimée.'); return; }
    onSave({ name: name.trim(), category, purchaseDate: purchaseDate || undefined, purchasePrice: num(price), quantity: n, value: num(value), valueDate: valueDate || todayIso() });
  };

  return (
    <Modal open onClose={onClose} title={initial ? 'Modifier l’objet' : 'Ajouter un objet'} maxWidth="max-w-md">
      <div className="space-y-3.5">
        <label className="block"><span className={lbl}>Nom</span>
          <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="ex. Cartes Pokémon – display scellé" className="input-base w-full" /></label>
        <div>
          <span className={lbl}>Catégorie</span>
          <div role="radiogroup" aria-label="Catégorie" className="flex flex-wrap gap-1.5">
            {VALUABLE_CATEGORIES.map((c) => (
              <button key={c} role="radio" aria-checked={category === c} onClick={() => setCategory(c)}
                className={`rounded-full border px-2.5 py-1 text-[12.5px] transition ${category === c ? 'border-line-strong bg-bg-hover font-semibold text-ink' : 'border-line text-ink-muted hover:text-ink'}`}>{c}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[88px_1fr_1fr] gap-3">
          <label className="block" title="Nombre d’exemplaires identiques (ex. 4 coffrets pareils) : les prix sont à l’unité"><span className={lbl}>Quantité</span>
            <input type="number" min={1} step={1} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input-base num w-full text-right" /></label>
          <label className="block"><span className={lbl}>Acheté en</span>
            <input type="month" value={purchaseDate} max={todayIso().slice(0, 7)} onChange={(e) => setPurchaseDate(e.target.value)} className="input-base w-full" /></label>
          <label className="block"><span className={lbl}>Prix payé (€){per}</span>
            <DecimalInput value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" className="input-base num w-full text-right" /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className={lbl}>Valeur estimée (€){per}</span>
            <DecimalInput value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} placeholder="0" className="input-base num w-full text-right" /></label>
          <label className="block"><span className={lbl}>Estimée le</span>
            <input type="date" value={valueDate} max={todayIso()} onChange={(e) => setValueDate(e.target.value)} className="input-base w-full" /></label>
        </div>
        {n > 1 && num(value) > 0 && <p className="num text-xs text-ink">Soit {Math.round(num(value) * n).toLocaleString('fr-FR')}&nbsp;€ pour les {n}.</p>}
        <p className="text-xs text-ink-muted">Valeur estimée : ce que tu en tirerais en le revendant (ex. dernières ventes sur Cardmarket ou eBay). Laisse le prix payé vide si tu ne le connais pas.</p>
        {error && <p role="alert" className="text-[13px] text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="btn-ghost">Annuler</button>
          <button onClick={save} className="btn-primary">{initial ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Updating the estimated value, with the history of the former estimates. */
export function EstimateForm({ item, onClose, onSave }: { item: Valuable; onClose: () => void; onSave: (date: string, value: number) => void }) {
  const [value, setValue] = useState(String(unitValue(item)));
  const n = qty(item);
  const [date, setDate] = useState(todayIso());
  const history = [...item.estimates].reverse();
  return (
    <Modal open onClose={onClose} title="Mettre à jour l’estimation" maxWidth="max-w-sm">
      <p className="text-[13px] text-ink-muted">{item.name}{n > 1 && <> · {n} exemplaires (valeur à l’unité)</>}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block"><span className={lbl}>Valeur estimée (€){n > 1 ? ' à l’unité' : ''}</span>
          <DecimalInput autoFocus value={value} onChange={(e) => setValue(e.target.value)} className="input-base num w-full text-right" /></label>
        <label className="block"><span className={lbl}>Estimée le</span>
          <input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} className="input-base w-full" /></label>
      </div>
      {history.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-[12.5px] font-medium text-ink">Estimations précédentes</div>
          <ul className="num max-h-40 space-y-0.5 overflow-y-auto text-[12.5px]" data-testid="historique-estimations">
            {history.map((e) => <li key={e.date} className="flex justify-between"><span className="text-ink-muted">{e.date.split('-').reverse().join('/')}</span><span className="text-ink">{Math.round(e.value).toLocaleString('fr-FR')}&nbsp;€</span></li>)}
          </ul>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="btn-ghost">Annuler</button>
        <button onClick={() => { if (num(value) > 0) onSave(date || todayIso(), num(value)); }} disabled={!(num(value) > 0)} className="btn-primary disabled:opacity-40">Enregistrer</button>
      </div>
    </Modal>
  );
}
