import { useEffect, type ReactNode } from 'react';
import { useSoftExit } from '@/useSoftExit';

/** A window on the right side (an order): the page behind stays in view. */
export default function SideSheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useSoftExit<HTMLDivElement>(0);
  useEffect(() => {
    // A window opened on top of the panel closes first.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && document.querySelectorAll('[role=dialog][aria-modal=true]').length <= 1) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return <div ref={box} className="side-sheet fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={label}>{children}</div>;
}
