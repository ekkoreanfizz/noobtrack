import { useRef, useState } from 'react';
import type { Valuable } from '@/types';
import { eur0 } from '@/format';
import { DecimalInput, Modal } from '@/components/ui';
import Amount from '@/components/Amount';
import Drawing from '@/components/valuables/Drawing';
import { priceDate, unitText } from '@/components/valuables/words';
import { currentValue, isStale, qty, unitValue } from '@/valuables';
import { useSlideIn } from '@/useGlide';

/** « Mettre à jour les prix »: the objects one after the other, the oldest prices first; nothing is written before the end. */
export default function PriceRound({ list, onClose, onSave }: { list: Valuable[]; onClose: () => void; onSave: (prices: Map<string, number>) => void }) {
  const [queue] = useState(() => [...list].sort((a, b) => Number(isStale(b)) - Number(isStale(a)) || currentValue(b) - currentValue(a)));
  const [seen, setSeen] = useState<Map<string, number>>(new Map());
  const [at, setAt] = useState(0);
  const [price, setPrice] = useState(() => String(unitValue(queue[0]) || ''));
  const box = useRef<HTMLDivElement>(null);
  useSlideIn(box, at);
  const v = queue[at] as Valuable | undefined;
  const before = list.reduce((s, x) => s + currentValue(x), 0);
  const total = list.reduce((s, x) => s + (seen.get(x.id) ?? unitValue(x)) * qty(x), 0), diff = total - before;
  const show = (i: number, now = seen) => { setAt(i); const x = queue[i]; if (x) setPrice(String((now.get(x.id) ?? unitValue(x)) || '')); };
  const next = (value: number) => {
    const now = new Map(seen);
    // Without any price, the object is left as it is.
    if (value > 0) now.set(v!.id, value);
    setSeen(now); show(at + 1, now);
  };
  return (
    <Modal side open onClose={onClose} title={v ? 'Mettre à jour les prix' : 'Prix à jour'} maxWidth="max-w-lg">
      {v ? (
        <div className="num grid gap-4 overflow-x-clip">
          <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={at} aria-label="Objets vus"><i className="block h-full rounded-full bg-accent-teal transition-[width] duration-500" style={{ width: `${(at / queue.length) * 100}%` }} /></div>
          <div className="flex justify-between text-[13.5px] text-ink-muted"><span>{at + 1} sur {queue.length}</span><span>Total <Amount value={total} /></span></div>
          <div ref={box} className="grid justify-items-center gap-1.5 text-center">
            <Drawing v={v} className="h-[140px] max-w-full" />
            <h3 className="mt-1 text-lg font-semibold text-ink">{v.name}{qty(v) > 1 && ` ×${qty(v)}`}</h3>
            <p className="text-[13.5px] text-ink-muted">{unitValue(v) > 0 ? `${unitText(unitValue(v))}${qty(v) > 1 ? ' l’un' : ''}, ${priceDate(v)}` : 'Pas encore de prix'}</p>
          </div>
          <form className="mx-auto grid w-full max-w-[340px] gap-3" onSubmit={(e) => { e.preventDefault(); next(Number(price) || unitValue(v)); }}>
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Prix aujourd’hui{qty(v) > 1 ? ', pour un seul' : ''} (€)</span>
              <DecimalInput key={v.id} autoFocus value={price} onFocus={(e) => e.target.select()} onChange={(e) => setPrice(e.target.value)} className="input-base num w-full text-right" /></label>
            <div className="flex justify-between gap-2">
              <button type="button" onClick={() => next(unitValue(v))} className="btn-ghost">Pas changé</button>
              <button className="btn-primary">Suivant</button>
            </div>
          </form>
          <div className="flex justify-center gap-6 text-[13.5px] font-semibold text-brand">
            {at > 0 && <button type="button" onClick={() => show(at - 1)} className="hover:underline">Précédent</button>}
            <button type="button" onClick={() => show(queue.length)} className="hover:underline">Terminer maintenant</button>
          </div>
        </div>
      ) : (
        <div className="num grid justify-items-center gap-2 py-3 text-center">
          <span className="text-[13.5px] text-ink-muted">{seen.size} objet{seen.size > 1 ? 's' : ''} vu{seen.size > 1 ? 's' : ''}</span>
          <div className="font-display text-[44px] font-semibold leading-tight text-ink">{eur0(total)}</div>
          <p className="text-ink">{Math.round(diff) ? <><b className={`font-semibold ${diff >= 0 ? 'text-gain' : 'text-accent-red'}`}>{diff >= 0 ? '+' : '−'}{eur0(Math.abs(diff))}</b> depuis la dernière fois</> : 'Aucun changement'}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">Ne rien changer</button>
            <button type="button" autoFocus disabled={!seen.size} onClick={() => onSave(seen)} className="btn-primary disabled:opacity-40">Enregistrer</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
