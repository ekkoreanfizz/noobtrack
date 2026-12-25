import type { ReactNode } from 'react';
import { useSoftExit } from '@/useSoftExit';

/** A window on the right side (an order): the page behind stays in view. */
export default function SideSheet({ label, children }: { label: string; children: ReactNode }) {
  const box = useSoftExit<HTMLDivElement>(0);
  return <div ref={box} className="side-sheet fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={label}>{children}</div>;
}
