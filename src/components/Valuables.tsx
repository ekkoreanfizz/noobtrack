import { useEffect, useRef, useState } from 'react';
import type { AppState, Valuable } from '@/types';
import { eur0, fr, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import ValuableForm, { EstimateForm } from '@/components/valuables/ValuableForm';
import { currentValue, isStale, lastEstimate, STALE_DAYS, valuablesTotals, withEstimate } from '@/valuables';

const monthFr = (ym?: string) => (ym ? ym.split('-').reverse().join('/') : '—');
const dateMonth = (iso?: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${eur0(Math.abs(n))}`;

/** "Objets de valeur": collections, watches, physical gold… counted in net worth at their estimated value. */
export default function Valuables({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const list = state.valuables ?? [];
  const t = valuablesTotals(state);
  const [editing, setEditing] = useState<Valuable | 'new' | null>(null);
  const [estimating, setEstimating] = useState<Valuable | null>(null);
  const [toDelete, setToDelete] = useState<Valuable | null>(null);
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const save = (f: Parameters<Parameters<typeof ValuableForm>[0]['onSave']>[0]) => {
    const old = editing !== 'new' ? editing : null;
    const base: Valuable = old ?? { id: uid(), name: '', category: 'Collection', purchasePrice: 0, estimates: [] };
    const changedValue = !old || currentValue(old) !== f.value || lastEstimate(old)?.date !== f.valueDate;
    const v: Valuable = {
      ...base, name: f.name, category: f.category, purchaseDate: f.purchaseDate, purchasePrice: f.purchasePrice,
      estimates: changedValue ? withEstimate(base, f.valueDate, f.value).estimates : base.estimates,
    };
    set((p) => ({ ...p, valuables: old ? (p.valuables ?? []).map((x) => (x.id === old.id ? v : x)) : [...(p.valuables ?? []), v] }));
    setEditing(null);
  };
  const remove = (v: Valuable) => {
    const before = state.valuables ?? [];
    set((p) => ({ ...p, valuables: (p.valuables ?? []).filter((x) => x.id !== v.id) }));
    window.clearTimeout(undoTimer.current);
    setUndo({ label: `${v.name} supprimé`, restore: () => set((p) => ({ ...p, valuables: before })) });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };

  const card = 'rounded-xl border border-line bg-bg-card';
  const sorted = [...list].sort((a, b) => currentValue(b) - currentValue(a));
  const anyStale = list.some((v) => isStale(v));
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Objets de valeur · {list.length} objet{list.length > 1 ? 's' : ''}</div>
          <h1 className="font-display num mt-1 text-[34px] sm:text-[40px] font-semibold leading-tight text-ink">{eur0(t.value)}</h1>
          <div className="mt-0.5 text-sm text-ink-muted">Collections, montres, or physique… comptés dans ton patrimoine à leur valeur estimée</div>
        </div>
        <button onClick={() => setEditing('new')} className="btn-primary">+ Ajouter un objet</button>
      </div>

      {list.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun objet pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute une collection (cartes Pokémon…), une montre, de l’or physique ou un véhicule : il compte dans ton patrimoine à la valeur que tu estimes.</p>
          <button onClick={() => setEditing('new')} className="btn-primary mt-4">+ Ajouter un objet</button>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`${card} px-5 py-4`}><div className="text-[12.5px] text-ink-muted">Valeur estimée</div><div className="num mt-0.5 text-2xl font-semibold text-ink">{eur0(t.value)}</div></div>
            <div className={`${card} px-5 py-4`} title="Les objets sans prix payé comptent pour 0"><div className="text-[12.5px] text-ink-muted">Payé</div><div className="num mt-0.5 text-2xl font-semibold text-ink">{eur0(t.paid)}</div></div>
            <div className={`${card} px-5 py-4`} title="Sur les objets dont le prix payé est connu">
              <div className="text-[12.5px] text-ink-muted">Plus-value estimée</div>
              {t.gainPct === null ? <div className="mt-1 text-sm text-ink-faint">Indique un prix payé pour la voir</div> : (
                <><div className={`num mt-0.5 text-2xl font-semibold ${t.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{signed(t.gain)}</div>
                  <div className={`num text-xs ${t.gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{t.gainPct >= 0 ? '+' : ''}{fr(t.gainPct, 1)}&nbsp;%</div></>
              )}
            </div>
          </div>

          <section className={`${card} px-5 py-3 sm:px-6`}>
            <div className="overflow-x-auto">
              <table className="num w-full min-w-[640px] text-[13.5px]">
                <thead><tr className="text-[12.5px] text-ink-muted">
                  <th className="py-2 text-left font-medium">Objet</th><th className="py-2 text-right font-medium">Acheté en</th><th className="py-2 text-right font-medium">Payé</th>
                  <th className="py-2 text-right font-medium">Valeur estimée</th><th className="py-2 text-right font-medium">Estimée le</th><th className="py-2 text-right font-medium">+/-</th><th />
                </tr></thead>
                <tbody>
                  {sorted.map((v) => {
                    const val = currentValue(v);
                    const gain = v.purchasePrice > 0 ? ((val - v.purchasePrice) / v.purchasePrice) * 100 : null;
                    const stale = isStale(v);
                    return (
                      <tr key={v.id} className="border-t border-line-soft">
                        <td className="py-2.5"><div className="font-medium text-ink">{v.name}</div><div className="text-xs text-ink-muted">{v.category}</div></td>
                        <td className="py-2.5 text-right text-ink-muted">{monthFr(v.purchaseDate)}</td>
                        <td className="py-2.5 text-right text-ink-muted">{v.purchasePrice > 0 ? eur0(v.purchasePrice) : '—'}</td>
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
