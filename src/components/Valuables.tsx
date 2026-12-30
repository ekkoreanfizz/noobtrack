import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Valuable } from '@/types';
import { eur0, isoLocal, uid } from '@/format';
import { Modal } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { useSort } from '@/components/SortHeader';
import ImportValuables from '@/components/valuables/ImportValuables';
import ObjectList, { COLS, NAMES, sortValue, type Col } from '@/components/valuables/ObjectList';
import ObjectWindow from '@/components/valuables/ObjectWindow';
import PriceRound from '@/components/valuables/PriceRound';
import Showcase from '@/components/valuables/Showcase';
import ValuableForm, { type TypedObject } from '@/components/valuables/ValuableForm';
import ValuablesHero from '@/components/valuables/ValuablesHero';
import { byKind, familyOf, matches } from '@/shelves';
import { store } from '@/store';
import { offerUndo } from '@/undo';
import { useGlide } from '@/useGlide';
import { currentValue, isStale, lastEstimate, unitValue, withEstimate } from '@/valuables';

type Shown = { what: 'add' | 'import' | 'prices' } | { what: 'open' | 'edit' | 'delete'; id: string } | null;
const VIEW = 'noobtrack-objets-vue';
const pill = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover';

/** « Objets de valeur »: collections, watches, gold… by category on shelves (or as a list), counted in net worth at the price typed. */
export default function Valuables({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const list = useMemo(() => state.valuables ?? [], [state.valuables]);
  const [shown, setShown] = useState<Shown>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'vitrine' | 'liste'>(() => (store.getItem(VIEW) === 'liste' ? 'liste' : 'vitrine'));
  const { sort, toggle, apply } = useSort('objets', COLS, { key: 'value', dir: 'desc' });
  const box = useRef<HTMLDivElement>(null);

  const shelves = useMemo(() => {
    const by = new Map<string, Valuable[]>();
    for (const v of list) by.set(familyOf(v), [...(by.get(familyOf(v)) ?? []), v]);
    return [...by].map(([name, items]) => ({ name, n: items.length, value: items.reduce((s, v) => s + currentValue(v), 0) })).sort((a, b) => b.value - a.value);
  }, [list]);
  const shelf = picked && shelves.some((s) => s.name === picked) ? picked : null;
  const items = apply(list.filter((v) => (!shelf || familyOf(v) === shelf) && matches(v, query)), sortValue);
  // The fullest first: it takes a whole row, the small ones share the next.
  const groups = shelves.map((s) => ({ name: s.name, kinds: byKind(items.filter((v) => familyOf(v) === s.name)) })).map((g) => ({ ...g, items: g.kinds.flatMap((k) => k.items) }))
    .filter((g) => g.items.length > 0).sort((a, b) => b.items.length - a.items.length);
  // What went away because of the search or a shelf just goes; an object deleted slides out.
  const filter = `${view}|${shelf}|${query}`, lastFilter = useRef(filter), quiet = lastFilter.current !== filter;
  useEffect(() => { lastFilter.current = filter; }, [filter]);
  useGlide(box, `${view}:${(view === 'liste' ? items : groups.flatMap((g) => g.items)).map((v) => v.id).join()}`, quiet);
  const old = list.filter((v) => isStale(v)).length;

  const close = () => setShown(null);
  const target = shown && 'id' in shown ? list.find((v) => v.id === shown.id) : undefined;
  const write = (next: (l: Valuable[]) => Valuable[], said?: string) => {
    const before = state;
    set((p) => ({ ...p, valuables: next(p.valuables ?? []) }));
    if (said) offerUndo(said, before);
    close();
  };
  const save = (f: TypedObject) => {
    const was = target;
    const base: Valuable = was ?? { id: uid(), name: '', category: 'Collection', purchasePrice: 0, estimates: [] };
    const priced = !was || unitValue(was) !== f.value || lastEstimate(was)?.date !== f.valueDate;
    const v: Valuable = {
      ...base, name: f.name, category: f.category, shelf: f.shelf, purchaseDate: f.purchaseDate, purchasePrice: f.purchasePrice, quantity: f.quantity > 1 ? f.quantity : undefined,
      estimates: priced ? withEstimate(base, f.valueDate, f.value).estimates : base.estimates,
    };
    write((l) => (was ? l.map((x) => (x.id === was.id ? v : x)) : [...l, v]));
  };
  const show = (v: 'vitrine' | 'liste') => { setView(v); try { store.setItem(VIEW, v); } catch { /* not kept */ } };
  const chip = (on: boolean) => `rounded-full border-[1.5px] px-4 py-1.5 text-[13px] transition-colors ${on ? 'border-brand bg-brand font-medium text-on-brand' : 'border-line bg-bg-card text-ink hover:bg-bg-hover'}`;

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Objets de valeur</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShown({ what: 'import' })} className={pill} title="Importer plusieurs objets d’un coup depuis un fichier Excel">Importer un tableau</button>
          <button onClick={() => setShown({ what: 'add' })} className={list.length ? pill : 'btn-primary rounded-full py-1.5 text-[13px]'}>+ Ajouter un objet</button>
          {list.length > 0 && <button onClick={() => setShown({ what: 'prices' })} className="btn-primary num rounded-full py-1.5 text-[13px]" title={old ? `${old} prix de plus de six mois` : 'Revoir les prix un par un'}>Mettre à jour les prix{old > 0 && ` (${old})`}</button>}
        </div>
      </div>

      {list.length === 0 ? (
        <section className={`${DASH_FRAME} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun objet pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute une collection, une montre, de l’or ou un véhicule : il compte dans ton patrimoine au prix que tu indiques.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => setShown({ what: 'import' })} className="btn-ghost">Importer un tableau</button>
            <button onClick={() => setShown({ what: 'add' })} className="btn-primary">+ Ajouter un objet</button>
          </div>
        </section>
      ) : (
        <>
          <ValuablesHero list={list} shelves={shelves} shelf={shelf} onShelf={(s) => setPicked(shelf === s ? null : s)} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {shelves.length > 1 ? (
              <div role="radiogroup" aria-label="Catégorie affichée" className="num flex min-w-0 flex-wrap gap-2">
                <button role="radio" aria-checked={!shelf} onClick={() => setPicked(null)} className={chip(!shelf)}>Tout</button>
                {shelves.map((s) => <button key={s.name} role="radio" aria-checked={shelf === s.name} onClick={() => setPicked(shelf === s.name ? null : s.name)} title={eur0(s.value)} className={chip(shelf === s.name)}>{s.name} <span className="opacity-70">{s.n}</span></button>)}
              </div>
            ) : <span />}
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher" aria-label="Chercher un objet" className="input-base w-40" />
              <select value={sort?.key ?? 'value'} onChange={(e) => toggle(e.target.value as Col)} aria-label="Trier par" className="input-base">
                {(Object.keys(NAMES) as Col[]).map((k) => <option key={k} value={k}>{NAMES[k]}</option>)}
              </select>
              <button onClick={() => show(view === 'liste' ? 'vitrine' : 'liste')} className={pill}>{view === 'liste' ? 'Vitrine' : 'Liste'}</button>
            </div>
          </div>
          <div ref={box} className="relative">
            {items.length === 0 ? <p className={`${DASH_FRAME} px-6 py-8 text-center text-sm text-ink-muted`}>Aucun objet ne correspond.</p>
              : view === 'liste' ? <ObjectList items={items} sort={sort} onSort={toggle} onOpen={(v) => setShown({ what: 'open', id: v.id })} />
                : <Showcase groups={groups} onOpen={(v) => setShown({ what: 'open', id: v.id })} />}
          </div>
        </>
      )}

      {shown?.what === 'import' && <ImportValuables list={list} onClose={close} onDone={(next, said) => write(() => next, said)} />}
      {shown?.what === 'prices' && <PriceRound list={list} onClose={close} onSave={(prices) => write((l) => l.map((v) => (prices.has(v.id) ? withEstimate(v, isoLocal(), prices.get(v.id)!) : v)), 'Prix enregistrés')} />}
      {(shown?.what === 'add' || (target && shown?.what === 'edit')) && <ValuableForm initial={target ?? null} known={shelves.map((s) => s.name)} onClose={close} onSave={save} />}
      {target && shown?.what === 'open' && (
        <ObjectWindow v={target} onClose={close} onPrice={(date, value) => write((l) => l.map((x) => (x.id === target.id ? withEstimate(x, date, value) : x)), 'Prix mis à jour')}
          onEdit={() => setShown({ what: 'edit', id: target.id })} onDelete={() => setShown({ what: 'delete', id: target.id })} />
      )}
      <Modal open={!!target && shown?.what === 'delete'} onClose={close} title="Supprimer l’objet" maxWidth="max-w-sm">
        {target && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{target.name}</strong> » et ses prix ?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={close} className="btn-ghost">Annuler</button>
              <button onClick={() => write((l) => l.filter((x) => x.id !== target.id), `${target.name} supprimé`)} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
