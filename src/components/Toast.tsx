import type { ReactNode } from 'react';
import { useSoftExit } from '@/useSoftExit';

/** A message at the bottom of the window (« supprimée · Annuler »): it slides in, and out. */
export default function Toast({ children, className }: { children: ReactNode; className: string }) {
  const box = useSoftExit<HTMLDivElement>(16);
  return <div ref={box} role="status" className={`toast-in fixed ${className}`}>{children}</div>;
}
