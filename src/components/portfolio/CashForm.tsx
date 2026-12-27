import { useEffect, useState } from 'react';
import { DecimalInput } from '@/components/ui';

/** « Déposer » or « Retirer », typed right in the « Liquidités » box of the account. */
export default function CashForm({ mode, currency, onSave, onClose }: { mode: 'deposit' | 'withdraw'; currency: '$' | '€'; onSave: (delta: number) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const amount = Number(text), word = mode === 'deposit' ? 'Déposer' : 'Retirer';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog], [role=menu]')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <form aria-label={`${word} des liquidités`} className="mt-1.5 grid gap-2 text-[12.5px]" onSubmit={(e) => { e.preventDefault(); if (amount > 0) { onSave(mode === 'deposit' ? amount : -amount); onClose(); } }}>
      <span className="flex items-center gap-1.5">
        <DecimalInput key={mode} step="100" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Montant" aria-label={`Montant (${currency})`} className="input-base num w-full min-w-0 rounded-lg px-2 py-1 text-right text-[13px]" /> {currency}
      </span>
      <span className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} className="font-semibold text-white underline">Annuler</button>
        <button disabled={!(amount > 0)} className="rounded-full bg-white px-3 py-1 font-semibold text-[rgb(var(--band-1))] disabled:opacity-60">{word}</button>
      </span>
    </form>
  );
}
