import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { unfold } from '@/motion';

/** Content shown by « Voir le détail »: it opens in height, and folds up before going away. */
export default function Unfold({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const [kept, setKept] = useState(open);
  const box = useRef<HTMLDivElement>(null), was = useRef(open), stop = useRef<() => void>();
  // While it folds up, it still shows what it held.
  const last = useRef<ReactNode>(null);
  if (open) last.current = children;
  if (open && !kept) setKept(true);
  useLayoutEffect(() => {
    if (was.current === open || !box.current) return;
    was.current = open;
    stop.current?.();
    stop.current = unfold(box.current, open, open ? undefined : () => setKept(false));
  }, [open, kept]);
  return open || kept ? <div ref={box} className={className}>{open ? children : last.current}</div> : null;
}
