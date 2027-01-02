import { useState } from 'react';
import { eur0 } from '@/format';
import { isDone, type ReturnField, type ReturnLine } from '@/taxReturn';

const toNum = (v: string) => Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0);

/** Amount typed by the user, changed on the spot. `base` = the typed part (the PER collectif is added by the app). */
function AmountField({ line, base, onSave, autoFocus }: { line: ReturnLine; base?: number; onSave: (v: number) => void; autoFocus?: boolean }) {
  const [text, setText] = useState(base ? String(base).replace('.', ',') : '');
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); onSave(toNum(text)); }}>
      <input autoFocus={autoFocus} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(/[^\d.,\s]/g, ''))} placeholder={line.field === 'income' || line.field === 'withheld' ? 'Sur l’année' : 'Montant'} aria-label={`Montant : ${line.title}`} className="input-base num w-28 text-right" />
      <button type="submit" className="btn-outline w-[104px]">Valider</button>
    </form>
  );
}

/** Lines of the return: box, what goes in it, amount, and a tick once it is done. */
export default function ReturnLines({ lines, verify = false, declared, typed, focus, onMark, onAmount }: {
  lines: ReturnLine[]; verify?: boolean; declared?: Record<string, number>; typed: Partial<Record<ReturnField, number>>; focus?: ReturnField | null;
  onMark: (line: ReturnLine, done: boolean) => void; onAmount: (field: ReturnField, v: number) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <ul>
      {lines.map((l, i) => {
        const done = isDone(l, declared);
        const edit = !!l.field && (editing === l.id || l.toFill);
        const copies = !verify && !l.both && l.amount !== null;
        return (
          <li key={l.id} className={`flex flex-wrap items-center gap-x-[18px] gap-y-2 py-4 ${i ? 'border-t border-line' : ''}`}>
            <span className={`num grid min-h-[34px] w-[86px] shrink-0 place-items-center rounded-lg border-[1.5px] px-1 text-center text-[14px] font-medium ${l.box ? 'border-brand text-brand' : 'border-dashed border-line-strong text-[12px] text-ink-muted'}`} title={l.box ? 'Numéro de la case dans la déclaration' : 'La case dépend de ta situation'}>{l.box ?? 'à voir'}</span>
            <div className="min-w-[220px] flex-1">
              <div className="font-medium text-ink">{l.title}</div>
              <div className="mt-0.5 text-[13px] text-ink-muted">{l.help}</div>
            </div>
            {edit ? (
              <AmountField key={`${l.id}-${editing}`} line={l} base={typed[l.field!]} autoFocus={editing === l.id || focus === l.field} onSave={(v) => { onAmount(l.field!, v); setEditing(null); }} />
            ) : (
              <div className="ml-auto flex items-center gap-4">
                {l.amount === null ? <span className="text-[14px] text-ink-muted">à lire</span>
                  : l.field ? <button onClick={() => setEditing(l.id)} title="Modifier ce montant" className="num text-[17px] font-medium text-ink underline decoration-line-strong decoration-dotted underline-offset-4 hover:text-brand">{eur0(l.amount)}</button>
                    : <span className="num text-[17px] font-medium text-ink">{eur0(l.amount)}</span>}
                <button aria-pressed={done} aria-label={`${l.title} : ${done ? 'fait' : copies ? 'copier le montant' : verify ? 'marquer vérifié' : 'marquer fait'}`}
                  title={done ? 'Cliquer pour décocher' : copies ? 'Copie le montant et coche la ligne' : undefined}
                  onClick={() => { if (!done && copies) void navigator.clipboard?.writeText(String(l.amount)).catch(() => undefined); onMark(l, !done); }}
                  className={`${done ? 'btn-primary' : 'btn-outline'} w-[104px]`}>{done ? (verify ? '✓ Vérifié' : '✓ Fait') : copies ? 'Copier' : verify ? 'Vérifié' : 'Fait'}</button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
