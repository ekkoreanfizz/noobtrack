import { useState } from 'react';
import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { Modal } from '@/components/ui';
import { eur, fr } from '@/format';

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

/** « Saisir le PRU » of an insurer's support: the statement has none, the insurer's app shows it (« PRU / parts »). */
export default function PruPrompt({ p, h, onSave, onClose }: { p: ComputedPosition; h: Holding | undefined; onSave: (pru: number | null) => void; onClose: () => void }) {
  const [txt, setTxt] = useState(h?.pruSaisi ? String(h.pruSaisi).replace('.', ',') : '');
  const v = num(txt);
  const ok = txt.trim() !== '' && Number.isFinite(v) && v > 0;
  const gain = ok ? (p.price / v - 1) * 100 : null;
  return (
    <Modal open onClose={onClose} title={`PRU de ${p.name}`} maxWidth="max-w-md">
      <div className="space-y-3 px-5 py-4 text-[13px]">
        <p className="text-ink-muted">Le relevé de l’assureur ne donne pas de prix d’achat par support. Ton appli BoursoBank l’affiche sous le cours : c’est le premier chiffre de la 2<sup>e</sup> ligne, « PRU / nombre de parts ».</p>
        <label className="block"><span className="text-ink">Prix de revient unitaire (PRU)</span>
          <span className="mt-1 flex items-center gap-2"><input autoFocus inputMode="decimal" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) onSave(v); }}
            className="input-base w-40" aria-label="PRU en euros" placeholder="ex. 5,27" /> €</span></label>
        <p className="num text-ink-muted">Cours de la part : {eur(p.price)} · {fr(p.qty, 4)} parts{gain !== null && <> · plus-value : <b className={gain >= 0 ? 'text-gain' : 'text-accent-red'}>{gain >= 0 ? '+' : '−'}{fr(Math.abs(gain), 2)}&nbsp;%</b> ({gain >= 0 ? '+' : '−'}{eur(Math.abs(p.qty * (p.price - v)))})</>}</p>
        <div className="flex items-center justify-end gap-2 pt-1">
          {h?.pruSaisi ? <button onClick={() => onSave(null)} className="mr-auto text-brand hover:underline" title="Revenir au PRU estimé d’après le total versé du contrat">Effacer le PRU saisi</button> : null}
          <button onClick={onClose} className="btn-ghost">Annuler</button>
          <button onClick={() => ok && onSave(v)} disabled={!ok} className="btn-primary">Enregistrer</button>
        </div>
      </div>
    </Modal>
  );
}
