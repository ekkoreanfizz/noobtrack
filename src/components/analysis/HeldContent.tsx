import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { holdUntilDrawn } from '@/motion';

function Content({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = ref.current; return () => holdUntilDrawn(el); }, []);
  return <div ref={ref}>{children}</div>;
}

/** What a sheet says of one title (`of`): the next title's takes its place at once when it is drawn, the head and the list do not move. */
export default function HeldContent({ of, children, className = '' }: { of: string; children: ReactNode; className?: string }) {
  return <div className={`relative ${className}`}><Content key={of}>{children}</Content></div>;
}
