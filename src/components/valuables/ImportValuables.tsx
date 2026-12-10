import { useState } from 'react';
import type { Valuable } from '@/types';
import { Modal } from '@/components/ui';
import { eur0 } from '@/format';
import { readXlsx } from '@/import/xlsxRead';
import { mergeImport, parseValuablesTable, type ImportLine } from '@/import/valuablesImport';

const lbl = 'mb-1.5 block text-[12.5px] text-ink-muted';
const todayIso = () => new Date().toISOString().slice(0, 10);
const monthsAgo = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); return d.toISOString().slice(0, 10); };

/** Importing a table of objects from an Excel file: choose the file, check the preview, confirm. */
export default function ImportValuables({ list, onClose, onDone }: {
  list: Valuable[]; onClose: () => void; onDone: (next: Valuable[], msg: string) => void;
}) {
  const [lines, setLines] = useState<ImportLine[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [valueDate, setValueDate] = useState(todayIso());
  const [oldDate, setOldDate] = useState(monthsAgo(18));

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError(null); setLines(null); setFileName(f.name);
    try {
      const res = parseValuablesTable(await readXlsx(await f.arrayBuffer()));
      if ('error' in res) setError(res.error);
      else if (!res.lines.length) setError('Aucune ligne avec une valeur trouvée dans ce tableau.');
      else setLines(res.lines);
    } catch {
      setError('Ce fichier n’a pas pu être lu. Il faut un fichier Excel (.xlsx) ; si c’est un autre format, enregistre-le en .xlsx depuis Excel.');
    }
  };

  const hasOld = !!lines?.some((l) => l.oldValue);
  const total = lines?.reduce((s, l) => s + l.value * l.quantity, 0) ?? 0;
  const items = lines?.reduce((s, l) => s + l.quantity, 0) ?? 0;
  const known = new Set(list.map((v) => v.name.trim().toLowerCase()));
  const nUpdate = lines?.filter((l) => known.has(l.name.trim().toLowerCase())).length ?? 0;
  const confirm = () => {
    if (!lines) return;
    const r = mergeImport(list, lines, valueDate || todayIso(), hasOld ? oldDate || null : null);
    onDone(r.list, `${r.added} ligne${r.added > 1 ? 's' : ''} ajoutée${r.added > 1 ? 's' : ''}${r.updated ? `, ${r.updated} mis à jour` : ''}`);
  };

  return (
    <Modal open onClose={onClose} title="Importer un tableau" maxWidth="max-w-2xl">
      <p className="text-[13px] text-ink-muted">
        Choisis un fichier Excel avec une ligne par objet. Colonnes lues : <strong className="text-ink">Produit</strong> (ou Nom), <strong className="text-ink">Quantité</strong>,
        {' '}<strong className="text-ink">Prix d’achat</strong>, <strong className="text-ink">Ancienne valeur</strong> et <strong className="text-ink">Valeur actuelle</strong> (à l’unité). Les lignes de total sont ignorées.
      </p>
      <label className="btn-ghost mt-3 inline-flex cursor-pointer items-center gap-2">
        Choisir un fichier Excel…
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" data-testid="import-fichier"
          onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {fileName && <span className="ml-2 text-[12.5px] text-ink-muted">{fileName}</span>}
      {error && <p role="alert" className="mt-3 text-[13px] text-accent-red">{error}</p>}

      {lines && (
        <div className="mt-4">
          <div className="text-[13px] text-ink"><strong>{lines.length}</strong> ligne{lines.length > 1 ? 's' : ''} · {items} objets · valeur totale <strong className="num">{eur0(total)}</strong>
            {nUpdate > 0 && <span className="text-ink-muted"> · {nUpdate} déjà présent{nUpdate > 1 ? 's' : ''} (mis à jour, pas en double)</span>}</div>
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-line">
            <table className="num w-full text-[12.5px]" data-testid="import-apercu">
              <thead className="sticky top-0 bg-bg-card"><tr className="text-ink-muted">
                <th className="px-2 py-1.5 text-left font-medium">Produit</th><th className="px-2 py-1.5 text-right font-medium">Qté</th>
                <th className="px-2 py-1.5 text-right font-medium">Payé/u</th>{hasOld && <th className="px-2 py-1.5 text-right font-medium">Avant/u</th>}
                <th className="px-2 py-1.5 text-right font-medium">Valeur/u</th>
              </tr></thead>
              <tbody>{lines.map((l, i) => (
                <tr key={i} className="border-t border-line-soft" title={l.note}>
                  <td className="px-2 py-1 text-ink">{l.name}</td><td className="px-2 py-1 text-right">{l.quantity}</td>
                  <td className="px-2 py-1 text-right text-ink-muted">{l.price ? eur0(l.price) : '—'}</td>
                  {hasOld && <td className="px-2 py-1 text-right text-ink-muted">{l.oldValue ? eur0(l.oldValue) : '—'}</td>}
                  <td className="px-2 py-1 text-right text-ink">{eur0(l.value)}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block"><span className={lbl}>Valeur actuelle estimée le</span>
              <input type="date" value={valueDate} max={todayIso()} onChange={(e) => setValueDate(e.target.value)} className="input-base w-full" /></label>
            {hasOld && <label className="block" title="Les anciennes valeurs sont gardées comme une estimation passée : tu verras l’évolution"><span className={lbl}>Anciennes valeurs, estimées le</span>
              <input type="date" value={oldDate} max={valueDate || todayIso()} onChange={(e) => setOldDate(e.target.value)} className="input-base w-full" /></label>}
          </div>
          <p className="mt-2 text-xs text-ink-muted">Catégorie « Collection ». Tu pourras tout modifier ensuite, ligne par ligne.</p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="btn-ghost">Annuler</button>
        <button onClick={confirm} disabled={!lines} className="btn-primary disabled:opacity-40">{lines ? `Importer ${lines.length} ligne${lines.length > 1 ? 's' : ''}` : 'Importer'}</button>
      </div>
    </Modal>
  );
}
