import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { AppState } from '@/types';
import Toast from '@/components/Toast';
import { UNDO_EVENT, type UndoOffer } from '@/undo';

const SHOWN_MS = 8000;

/** The bar at the bottom after a deletion: "Ligne supprimée · Annuler". */
export default function UndoToast({ set }: { set: (fn: (p: AppState) => AppState) => void }) {
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  const timer = useRef<number>();
  useEffect(() => {
    const on = (e: Event) => {
      setOffer((e as CustomEvent<UndoOffer>).detail);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOffer(null), SHOWN_MS);
    };
    window.addEventListener(UNDO_EVENT, on);
    return () => { window.removeEventListener(UNDO_EVENT, on); window.clearTimeout(timer.current); };
  }, []);
  if (!offer) return null;
  return (
    <Toast className="bottom-24 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-sm text-bg-card shadow-2xl md:bottom-6">
      <span>{offer.label}</span>
      <button onClick={() => { const b = offer.before; set(() => b); setOffer(null); }}
        className="flex items-center gap-1.5 rounded-md px-2 py-1 font-semibold text-bg-card underline-offset-2 hover:underline">
        <RotateCcw size={14} /> Annuler
      </button>
      <button onClick={() => setOffer(null)} aria-label="Fermer" className="rounded-md p-1 opacity-70 hover:opacity-100"><X size={14} /></button>
    </Toast>
  );
}
