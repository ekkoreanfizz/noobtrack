import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui';
import { fr } from '@/format';
import { parsePasted } from '@/fundNames';

/** Pasting a fund's country or sector table, copied from its page (justETF, issuer, factsheet). */
export default function PasteBreakdown({ name, onClose, onSave }: {
  name: string; onClose: () => void;
  onSave: (axis: 'countries' | 'sectors', weights: Record<string, number>) => void;
}) {
  const [axis, setAxis] = useState<'countries' | 'sectors'>('countries');
  const [text, setText] = useState('');
  const parsed = useMemo(() => parsePasted(text, axis), [text, axis]);
  const off = Math.abs(parsed.total - 100);
  const ok = parsed.rows.length > 0 && parsed.total <= 102;
  const save = () => {
    const w: Record<string, number> = {};
    for (const r of parsed.rows) w[r.name] = r.pct;
    onSave(axis, w);
  };
  const tab = (a: 'countries' | 'sectors', label: string) => (
    <button onClick={() => setAxis(a)} aria-pressed={axis === a}
      className={`rounded-md px-3 py-1 text-[12.5px] transition ${axis === a ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{label}</button>
  );
  return (
    <Modal side open onClose={onClose} title="Coller la répartition" maxWidth="max-w-md">
      <p className="text-[13px] text-ink-muted">{name}</p>
      <div className="mt-3 inline-flex rounded-lg bg-bg-hover p-0.5">{tab('countries', 'Pays')}{tab('sectors', 'Secteurs')}</div>
      <p className="mt-3 text-[12.5px] text-ink-muted">
        Copie le tableau des {axis === 'countries' ? 'pays' : 'secteurs'} depuis la page du fonds (justETF, site de l’émetteur…), puis colle-le ici.
        Une ligne par {axis === 'countries' ? 'pays' : 'secteur'}, avec son pourcentage.
      </p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} autoFocus aria-label="Tableau collé"
        placeholder={axis === 'countries' ? 'États-Unis 79,73 %\nRoyaume-Uni 4,55 %\nAutres 15,72 %' : 'Finance 45 %\nTechnologie 11,5 %\nAutres 43,5 %'}
        className="mt-2 h-32 w-full rounded-lg border border-line bg-bg-card p-2 font-mono text-[12px] text-ink outline-none focus:border-line-strong" />
      {text.trim() && (
        <div className="mt-3 text-[12.5px]" data-testid="apercu-colle">
          <div className="mb-1 font-semibold text-ink">Ce que l’appli a compris :</div>
          {parsed.rows.length === 0 ? <p className="text-ink-muted">Aucune ligne avec un pourcentage n’a été trouvée.</p> : (
            <ul className="num max-h-44 space-y-0.5 overflow-y-auto">
              {parsed.rows.map((r) => <li key={r.name} className="flex justify-between gap-3"><span className="truncate text-ink">{r.name}</span><span className="text-ink-muted">{fr(r.pct, 2)}&nbsp;%</span></li>)}
            </ul>
          )}
          {parsed.rows.length > 0 && (
            <p className={`num mt-1.5 ${off <= 2 ? 'text-gain' : 'text-accent-amber'}`}>
              {off <= 2 ? `✓ Total ${fr(parsed.total, 1)}\u00a0%` : parsed.total > 102 ? `Total ${fr(parsed.total, 1)}\u00a0% : plus de 100 %, vérifie le tableau collé.` : `Total ${fr(parsed.total, 1)}\u00a0% : le reste sera compté en « Non renseigné ».`}
            </p>
          )}
        </div>
      )}
      <div className="mt-4 win-foot justify-end">
        <button onClick={onClose} className="rounded-md border border-line px-3 py-1.5 text-[12.5px] text-ink hover:bg-bg-hover">Annuler</button>
        <button onClick={save} disabled={!ok} className="rounded-md bg-brand px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-40">Enregistrer</button>
      </div>
    </Modal>
  );
}
