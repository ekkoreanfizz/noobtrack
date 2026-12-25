import { useEffect, useRef, useState } from 'react';
import type { SavingsAccount } from '@/types';
import { eur, eur0 } from '@/format';

const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));

/**
 * A payment or a withdrawal typed on the livret's card: an amount, « Verser » or « Retirer », dated today unless changed.
 * It always moves the balance; moves from before the app are noted in « Mouvements et années ».
 */
export default function QuickMove({ account: a, todayIso, focusKey, onMove }: {
  account: SavingsAccount; todayIso: string;
  /** Changes when the app asks to type a payment here (« + » sheet, first steps). */
  focusKey: number;
  /** Signed amount and its date. */
  onMove: (amount: number, date: string) => void;
}) {
  const [text, setText] = useState('');
  const [date, setDate] = useState(todayIso);
  const [pickDate, setPickDate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focusKey) input.current?.focus(); }, [focusKey]);
  const amount = toNum(text);
  const typed = amount > 0;
  const room = a.ceiling > 0 ? a.ceiling - a.balance : Infinity;
  const full = room <= 0.005;
  const go = (side: 1 | -1) => {
    if (!typed) { setError('Écris d’abord un montant.'); input.current?.focus(); return; }
    if (side > 0 && amount > room + 0.005) { setError(`Il ne reste que ${eur0(room)} de place avant le plafond.`); return; }
    if (side < 0 && amount > a.balance + 1e-9) { setError(`Le solde est de ${eur(a.balance)} : impossible de retirer plus.`); return; }
    onMove(side * amount, date || todayIso);
    setText(''); setDate(todayIso); setPickDate(false); setError(null);
  };
  const ghost = 'rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover disabled:opacity-40';
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="num flex w-[130px] items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3.5 py-1.5 text-[13.5px] focus-within:border-brand">
          <input ref={input} value={text} inputMode="decimal" placeholder="Montant" aria-label={`Montant à verser ou retirer, ${a.name}`}
            onChange={(e) => { setText(e.target.value.replace(/[^\d.,\s]/g, '')); setError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !full) go(1); }} className="w-full min-w-0 bg-transparent text-right font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint" />
          <span className="text-ink-muted">€</span>
        </label>
        {!full && <button type="button" onClick={() => go(1)} className="btn-primary rounded-full py-1.5 text-[13px]">Verser</button>}
        <button type="button" onClick={() => go(-1)} disabled={a.balance <= 0} className={ghost}>Retirer</button>
        {pickDate
          ? <input type="date" aria-label="Date du mouvement" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} className="input-base py-1 text-[13px]" />
          : typed && <button type="button" onClick={() => setPickDate(true)} title="Changer la date" className="text-[12.5px] text-ink-muted underline decoration-dotted underline-offset-2 hover:text-ink">aujourd’hui</button>}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12.5px] text-accent-red">{error}</p>}
    </div>
  );
}
