import { useState } from 'react';
import { ClipboardPaste } from 'lucide-react';

/** One click: the text the user has just copied is read on this computer. If the clipboard is refused, a box opens to paste it by hand. */
export default function PasteButton({ label, how, onPaste, none, className = '' }: { label: string; how: string; onPaste: (text: string) => number; none: string; className?: string }) {
  const [box, setBox] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const read = (text: string) => { if (onPaste(text) > 0) { setBox(false); setNote(null); } else setNote(none); };
  const click = async () => {
    setNote(null);
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { setBox(true); return; }
    if (text.trim().length < 80) setNote(how); else read(text);
  };
  return (
    <div className={className}>
      <button type="button" onClick={click} title={how} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-bg-hover"><ClipboardPaste size={13} className="text-brand" />{label}</button>
      {box && <textarea aria-label={label} autoFocus placeholder={`${how} Colle ici (Ctrl + V).`} onChange={(e) => { if (e.target.value.trim().length >= 80) read(e.target.value); }} className="mt-2 h-[74px] w-full resize-none rounded-xl border-[1.5px] border-line bg-bg-input px-3 py-2 text-[12.5px] text-ink" />}
      {note && <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[12.5px] leading-snug text-ink">{note}</p>}
    </div>
  );
}
