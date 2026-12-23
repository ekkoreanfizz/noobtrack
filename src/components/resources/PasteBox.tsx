import { useState, type ReactNode } from 'react';
import { ClipboardPaste } from 'lucide-react';

/** A text the user copied (an article, a transcript): read on this computer, only what was found in it is kept. */
export default function PasteBox({ title, steps, label, onPaste, none }: { title: string; steps: ReactNode[]; label: string; onPaste: (text: string) => number; none: string }) {
  const [text, setText] = useState('');
  const [miss, setMiss] = useState(false);
  const read = () => { if (onPaste(text) > 0) { setText(''); setMiss(false); } else setMiss(true); };
  return (
    <div className="rounded-xl border-[1.5px] border-dashed border-line-strong/70 bg-bg-hover/40 px-4 py-3.5">
      <p className="flex items-center gap-2 text-[14px] font-semibold text-ink"><ClipboardPaste size={15} className="text-brand" />{title}</p>
      <div className="mt-2.5 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <ol className="flex flex-col gap-2">
          {steps.map((s, i) => <li key={i} className="flex gap-2.5 text-[13px] text-ink"><span className="num grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-[11.5px] font-semibold text-on-brand">{i + 1}</span><span>{s}</span></li>)}
        </ol>
        <div>
          <textarea aria-label={label} value={text} onChange={(e) => { setText(e.target.value); setMiss(false); }} placeholder="Colle le texte ici (Ctrl + V)" className="h-[92px] w-full resize-none rounded-xl border-[1.5px] border-line bg-bg-input px-3 py-2 text-[13px] text-ink" />
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <button type="button" onClick={read} disabled={text.trim().length < 80} className="btn-primary rounded-full px-4 py-1.5 text-[13px] disabled:opacity-40">Trouver les titres</button>
            <span className="text-[11.5px] text-ink-muted">Le texte est lu sur ton PC et n’est pas gardé.</span>
          </div>
          {miss && <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">{none}</p>}
        </div>
      </div>
    </div>
  );
}
