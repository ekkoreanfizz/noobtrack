import { useEffect, useRef, useState } from 'react';
import type { AppState, Valuable } from '@/types';
import { eur0, fr, uid } from '@/format';
import { Car, Coins, Gem, Layers, Package, Palette, Watch } from 'lucide-react';
import { Modal, RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import ValuablesHero from '@/components/valuables/ValuablesHero';
import ValuableForm, { EstimateForm } from '@/components/valuables/ValuableForm';
import ImportValuables from '@/components/valuables/ImportValuables';
import { SortTh, useSort } from '@/components/SortHeader';
import { currentValue, isStale, lastEstimate, paidTotal, qty, STALE_DAYS, unitValue, VALUABLE_CATEGORIES, valuablesTotals, withEstimate } from '@/valuables';

const COLS = { name: 'text', bought: 'number', paid: 'number', value: 'number', date: 'number', gain: 'number' } as const;
const gainPct = (v: Valuable) => (v.purchasePrice > 0 ? ((currentValue(v) - paidTotal(v)) / paidTotal(v)) * 100 : null);

const monthFr = (ym?: string) => (ym ? ym.split('-').reverse().join('/') : '—');
const dateMonth = (iso?: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const ICONS: Record<string, typeof Gem> = { Collection: Layers, Montre: Watch, 'Or / métal physique': Coins, Véhicule: Car, Art: Palette, Autre: Package };
const ICON_BG: Record<string, string> = { Collection: 'bg-[#f6e6ef] text-[#8e6386]', Montre: 'bg-[#e3eef3] text-accent-blue', 'Or / métal physique': 'bg-[#f7ecd2] text-accent-amber', Véhicule: 'bg-[#eef0e3] text-accent-teal', Art: 'bg-[#f6e3da] text-[#a4573a]', Autre: 'bg-bg-hover text-ink-muted' };

/** "Objets de valeur": collections, watches, physical gold… counted in net worth at their estimated value. */
export default function Valuables({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const list = state.valuables ?? [];
  const [editing, setEditing] = useState<Valuable | 'new' | null>(null);
  const [estimating, setEstimating] = useState<Valuable | null>(null);
  const [toDelete, setToDelete] = useState<Valuable | null>(null);
  const [importing, setImporting] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const { sort, toggle, apply } = useSort('objets', COLS, { key: 'value', dir: 'desc' });
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const save = (f: Parameters<Parameters<typeof ValuableForm>[0]['onSave']>[0]) => {
    const old = editing !== 'new' ? editing : null;
    const base: Valuable = old ?? { id: uid(), name: '', category: 'Collection', purchasePrice: 0, estimates: [] };
    const changedValue = !old || unitValue(old) !== f.value || lastEstimate(old)?.date !== f.valueDate;
    const v: Valuable = {
      ...base, name: f.name, category: f.category, purchaseDate: f.purchaseDate, purchasePrice: f.purchasePrice, quantity: f.quantity > 1 ? f.quantity : undefined,
      estimates: changedValue ? withEstimate(base, f.valueDate, f.value).estimates : base.estimates,
    };
    set((p) => ({ ...p, valuables: old ? (p.valuables ?? []).map((x) => (x.id === old.id ? v : x)) : [...(p.valuables ?? []), v] }));
    setEditing(null);
  };
  const toast = (label: string, restore: () => void) => {
    window.clearTimeout(undoTimer.current);
    setUndo({ label, restore });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };
  const remove = (v: Valuable) => {
    const before = state.valuables ?? [];
    set((p) => ({ ...p, valuables: (p.valuables ?? []).filter((x) => x.id !== v.id) }));
    toast(`${v.name} supprimé`, () => set((p) => ({ ...p, valuables: before })));
  };

  const card = DASH_FRAME;
  const pill = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover';
  const cats = VALUABLE_CATEGORIES.map((c) => ({ c, n: list.filter((v) => v.category === c).length })).filter((x) => x.n > 0);
  const category = cat && cats.some((x) => x.c === cat) ? cat : null;
  const shownList = category ? list.filter((v) => v.category === category) : list;
  const shownTotals = valuablesTotals({ valuables: shownList });
  const sorted = apply(shownList, (v, k) => k === 'name' ? v.name : k === 'bought' ? v.purchaseDate : k === 'paid' ? (v.purchasePrice > 0 ? paidTotal(v) : null)
    : k === 'value' ? currentValue(v) : k === 'date' ? lastEstimate(v)?.date : gainPct(v));
  const th = 'py-2 font-medium';
  const anyStale = list.some((v) => isStale(v));
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Objets de valeur</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setImporting(true)} className={pill} title="Importer plusieurs objets d’un coup depuis un fichier Excel">Importer un tableau</button>
          <button onClick={() => setEditing('new')} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un objet</button>
        </div>
      </div>

      {list.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun objet pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute une collection (cartes Pokémon…), une montre, de l’or physique ou un véhicule : il compte dans ton patrimoine à la valeur que tu estimes.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={() => setImporting(true)} className="btn-ghost">Importer un tableau</button>
            <button onClick={() => setEditing('new')} className="btn-primary">+ Ajouter un objet</button>
          </div>
        </section>
      ) : (
        <>
          <ValuablesHero list={list} onCategory={(c) => setCat(c)} />

          <section className={`${card} px-5 py-4 sm:px-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-line pb-3">
              <h2 className="text-[15px] font-semibold text-ink">Tes objets</h2>
            {cats.length > 1 && (
              <div role="radiogroup" aria-label="Catégorie affichée" className="flex flex-wrap gap-1.5">
                {[{ c: null as string | null, n: list.length, label: 'Toutes' }, ...cats.map((x) => ({ ...x, label: x.c as string }))].map((x) => (
                  <button key={x.label} role="radio" aria-checked={category === x.c} onClick={() => setCat(x.c)}
                    title={x.c ? `N’afficher que « ${x.c} »` : 'Afficher tous les objets'}
                    className={`rounded-full border-[1.5px] px-3 py-1 text-[12.5px] transition ${category === x.c ? 'border-brand bg-brand font-semibold text-white' : 'border-line text-ink-muted hover:text-ink'}`}>
                    {x.label} <span className={`num font-normal ${category === x.c ? 'text-white/75' : 'text-ink-muted'}`}>{x.n}</span>
                  </button>
                ))}
              </div>
            )}
            </div>
            <div className="overflow-x-auto">
              <table className="num mt-1 w-full min-w-[640px] text-[13.5px]">
                <thead><tr className="text-[12.5px] text-ink-muted">
                  <SortTh k="name" label="Objet" sort={sort} onSort={toggle} className={`${th} text-left`} />
                  <SortTh k="bought" label="Acheté en" sort={sort} onSort={toggle} right className={`${th} text-right`} />
                  <SortTh k="paid" label="Payé" sort={sort} onSort={toggle} right className={`${th} text-right`} />
                  <SortTh k="value" label="Valeur estimée" sort={sort} onSort={toggle} right className={`${th} text-right`} />
                  <SortTh k="date" label="Estimée le" sort={sort} onSort={toggle} right className={`${th} text-right`} />
                  <SortTh k="gain" label="+/-" sort={sort} onSort={toggle} right className={`${th} text-right`} title="Plus ou moins-value en %" /><th />
                </tr></thead>
                <tbody>
                  {sorted.map((v) => {
                    const val = currentValue(v);
                    const n = qty(v);
                    const gain = gainPct(v);
                    const stale = isStale(v);
                    const Icon = ICONS[v.category] ?? Package;
                    return (
                      <tr key={v.id} className="border-t border-line-soft">
                        <td className="py-2" title={v.note}>
                          <div className="flex items-center gap-2.5">
                          <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-lg ${ICON_BG[v.category] ?? ICON_BG.Autre}`}><Icon size={15} /></span>
                          <div className="min-w-0">
                          <div className="font-medium text-ink">{v.name}{n > 1 && <span className="ml-1.5 rounded bg-bg-hover px-1.5 py-px text-[11.5px] font-semibold text-ink-muted" title={`${n} exemplaires`}>×{n}</span>}</div>
                          <div className="text-xs text-ink-muted">{v.category}{n > 1 && <> · {eur0(unitValue(v))} l’unité</>}{v.note && <span className="ml-1 text-ink-faint" aria-label={v.note}>ⓘ</span>}</div>
                          </div></div>
                        </td>
                        <td className="py-2.5 text-right text-ink-muted">{monthFr(v.purchaseDate)}</td>
                        <td className="py-2.5 text-right text-ink-muted">{v.purchasePrice > 0 ? eur0(paidTotal(v)) : '—'}</td>
                        <td className="py-2.5 text-right">
                          <button onClick={() => setEstimating(v)} className="rounded px-1 font-semibold text-ink hover:bg-bg-hover" title="Cliquer pour mettre à jour l’estimation">{eur0(val)}</button>
                        </td>
                        <td className={`py-2.5 text-right ${stale ? 'text-accent-amber' : 'text-ink-muted'}`} title={stale ? 'Estimation de plus de 6 mois : pense à la mettre à jour' : undefined}>
                          {dateMonth(lastEstimate(v)?.date)}{stale && <span aria-hidden> ●</span>}
                        </td>
                        <td className={`py-2.5 text-right ${gain === null ? 'text-ink-faint' : gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain === null ? '—' : `${gain >= 0 ? '+' : ''}${fr(gain, 1)}\u00a0%`}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <RowMenu label={`Plus d’actions pour ${v.name}`} items={[
                            { label: 'Mettre à jour l’estimation', onClick: () => setEstimating(v) },
                            { label: 'Modifier', onClick: () => setEditing(v) },
                            { label: 'Supprimer l’objet', danger: true, onClick: () => setToDelete(v) },
                          ]} />
                        </td>
                      </tr>
                    );
                  })}
                  {category && (
                    <tr className="border-t border-line font-semibold text-ink">
                      <td className="py-2.5">Total {category}</td><td />
                      <td className="py-2.5 text-right font-normal text-ink-muted">{shownTotals.paid > 0 ? eur0(shownTotals.paid) : '—'}</td>
                      <td className="py-2.5 text-right">{eur0(shownTotals.value)}</td><td />
                      <td className={`py-2.5 text-right ${shownTotals.gainPct === null ? 'text-ink-faint' : shownTotals.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{shownTotals.gainPct === null ? '—' : `${shownTotals.gainPct >= 0 ? '+' : ''}${fr(shownTotals.gainPct, 1)}\u00a0%`}</td><td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              {anyStale ? <><span className="text-accent-amber">●</span> Estimation de plus de {Math.round(STALE_DAYS / 30)} mois : clique sur la valeur pour la mettre à jour (les anciennes estimations sont gardées).</>
                : 'Clique sur une valeur pour mettre à jour son estimation (les anciennes sont gardées).'}
            </p>
          </section>
        </>
      )}

      {importing && <ImportValuables list={list} onClose={() => setImporting(false)} onDone={(next, msg) => {
        const before = state.valuables ?? [];
        set((p) => ({ ...p, valuables: next }));
        setImporting(false);
        toast(msg, () => set((p) => ({ ...p, valuables: before })));
      }} />}
      {editing && <ValuableForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={save} />}
      {estimating && <EstimateForm item={estimating} onClose={() => setEstimating(null)} onSave={(date, value) => {
        set((p) => ({ ...p, valuables: (p.valuables ?? []).map((x) => (x.id === estimating.id ? withEstimate(x, date, value) : x)) }));
        setEstimating(null);
      }} />}
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer l’objet" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » et ses estimations ?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => { const v = toDelete; setToDelete(null); remove(v); }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>
      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
