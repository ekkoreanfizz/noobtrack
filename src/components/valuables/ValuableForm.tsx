import { useState } from 'react';
import type { Valuable, ValuableCategory } from '@/types';
import { DecimalInput, Modal } from '@/components/ui';
import Drawing from '@/components/valuables/Drawing';
import { categoryOf, familyOf, gameOf, guessShelf, kindOf, KINDS, POKEMON, shelfOf } from '@/shelves';
import { lastEstimate, qty, unitValue } from '@/valuables';
import { eur0, isoLocal } from '@/format';

const lbl = 'mb-2 block text-[12.5px] text-ink-muted';
const num = (v: string) => Math.max(0, Number(v) || 0);
export interface TypedObject { name: string; category: ValuableCategory; shelf?: string; purchaseDate?: string; purchasePrice: number; quantity: number; value: number; valueDate: string }

/** What is written for each usual category; Pokémon keeps the kind read in the name. */
const USUAL: Record<string, string> = { Montres: 'Montre', Or: 'Or', Véhicules: 'Véhicule', Art: 'Art', Autres: 'Collection' };

/** Adding or changing an object: name, category (proposed from the name), purchase, price today. `known`: categories already in use. */
export default function ValuableForm({ initial, known, onClose, onSave }: { initial: Valuable | null; known: string[]; onClose: () => void; onSave: (v: TypedObject) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  /** Chosen by hand; null: follows the name. */
  const [picked, setPicked] = useState<string | null>(initial ? initial.shelf ?? (shelfOf(initial) === guessShelf(initial.name) ? null : shelfOf(initial)) : null);
  const [own, setOwn] = useState<string | null>(null);
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? '');
  const [price, setPrice] = useState(initial?.purchasePrice ? String(initial.purchasePrice) : '');
  const [value, setValue] = useState(initial ? String(unitValue(initial) || '') : '');
  const [quantity, setQuantity] = useState(initial ? String(qty(initial)) : '1');
  const [valueDate, setValueDate] = useState(initial ? lastEstimate(initial)?.date ?? isoLocal() : isoLocal());
  const [error, setError] = useState<string | null>(null);
  const n = Math.max(1, Math.round(Number(quantity) || 1)), per = n > 1 ? ', pour un seul' : '';
  const guess = guessShelf(name), shelf = own?.trim() || picked || guess;
  // A category of the user's own keeps the category read from the name: gold stays gold.
  const category = categoryOf(shelf) ?? initial?.category ?? categoryOf(guess) ?? 'Collection';
  const typed = own?.trim() || picked || undefined;
  const placed = { name, category, shelf: typed }, family = familyOf(placed), kind = kindOf(placed);
  const families = [...new Set([POKEMON, ...Object.keys(USUAL), ...known, ...(own === null ? [family] : [])])];
  const read = KINDS.includes(guess), pokemon = (gameOf(name) ?? POKEMON) === POKEMON;
  const pick = (s: string) => { setPicked(s); setOwn(null); };

  const save = () => {
    if (!name.trim()) { setError('Donne un nom à l’objet.'); return; }
    if (!(num(value) > 0)) { setError('Indique son prix aujourd’hui.'); return; }
    // Kept only when it is not the one the name gives.
    const bare = { name: name.trim(), category }, kept = { ...bare, shelf: typed }, same = familyOf(bare) === familyOf(kept) && kindOf(bare) === kindOf(kept);
    onSave({ name: name.trim(), category, shelf: same ? undefined : typed, purchaseDate: purchaseDate || undefined, purchasePrice: num(price), quantity: n, value: num(value), valueDate: valueDate || isoLocal() });
  };
  const chip = (on: boolean) => `rounded-full border-[1.5px] px-2 py-1 text-[12.5px] transition-colors ${on ? 'border-brand bg-brand font-medium text-on-brand' : 'border-line bg-bg-card text-ink-muted hover:text-ink'}`;

  return (
    <Modal side open onClose={onClose} title={initial ? 'Modifier l’objet' : 'Ajouter un objet'} maxWidth="max-w-lg">
      <form className="num grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="flex items-end gap-4">
          <Drawing v={{ name: name || 'objet', category, shelf: typed, quantity: n }} className="h-[84px] w-[96px] shrink-0" />
          <label className="block min-w-0 flex-1"><span className={lbl}>Nom</span>
            <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="ex. Display scellé, montre…" className="input-base w-full" /></label>
        </div>
        <div>
          <span className={lbl}>Catégorie</span>
          <div role="radiogroup" aria-label="Catégorie" className="flex flex-wrap gap-2">
            {families.map((f) => <button key={f} type="button" role="radio" aria-checked={own === null && family === f} onClick={() => pick(f === POKEMON && read && pokemon ? guess : USUAL[f] ?? f)} className={chip(own === null && family === f)}>{f}</button>)}
            {own === null ? <button type="button" onClick={() => setOwn('')} className={chip(false)}>+ Autre catégorie</button>
              : <input autoFocus aria-label="Nom de la catégorie" maxLength={24} value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Nom de la catégorie" className="input-base w-44 !rounded-full !py-1 text-[12.5px]" />}
          </div>
          {family === POKEMON && pokemon && (
            <div role="radiogroup" aria-label="Type" className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] text-ink-muted">Type</span>
              {KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => pick(k)} className={chip(kind === k)}>{k}</button>)}
              {!read && <button type="button" role="radio" aria-checked={kind === 'Collection'} onClick={() => pick(POKEMON)} className={chip(kind === 'Collection')}>Autre</button>}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[88px_1fr_1fr]">
          <label className="block" title="Nombre d’exemplaires identiques : les prix sont pour un seul"><span className={lbl}>Quantité</span>
            <input type="number" min={1} step={1} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input-base w-full text-right" /></label>
          <label className="block"><span className={lbl}>Acheté en</span>
            <input type="month" value={purchaseDate} max={isoLocal().slice(0, 7)} onChange={(e) => setPurchaseDate(e.target.value)} className="input-base w-full" /></label>
          <label className="col-span-2 block sm:col-span-1" title="Laisse vide si tu ne le connais pas"><span className={lbl}>Prix payé (€){per}</span>
            <DecimalInput value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" className="input-base w-full text-right" /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block" title="Ce que tu en tirerais en le revendant"><span className={lbl}>Prix aujourd’hui (€){per}</span>
            <DecimalInput value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} placeholder="0" className="input-base w-full text-right" /></label>
          <label className="block"><span className={lbl}>Vu le</span>
            <input type="date" value={valueDate} max={isoLocal()} onChange={(e) => setValueDate(e.target.value)} className="input-base w-full" /></label>
        </div>
        {n > 1 && num(value) > 0 && <p className="text-[13px] text-ink">Soit {eur0(num(value) * n)} pour les {n}.</p>}
        {error && <p role="alert" className="text-[13px] text-accent-red">{error}</p>}
        <div className="win-foot justify-end">
          <button type="button" onClick={onClose} className="btn-ghost">Annuler</button>
          <button className="btn-primary">{initial ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
      </form>
    </Modal>
  );
}
