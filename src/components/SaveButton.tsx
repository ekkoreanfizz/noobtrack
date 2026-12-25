import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { calm } from '@/motion';

/** A save button that stays on the page: once pressed it says so in its own place for a moment. In a form, it submits it. */
export default function SaveButton({ children, done = 'Enregistré', disabled, onClick, className = 'btn-primary rounded-full py-2 text-[13px]', title }: {
  children: ReactNode; done?: string; disabled?: boolean; onClick?: () => void; className?: string; title?: string;
}) {
  const [saved, setSaved] = useState(false), box = useRef<HTMLButtonElement>(null), timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const press = () => {
    onClick?.();
    setSaved(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), 1400);
    if (!calm()) box.current?.animate([{ transform: 'scale(0.96)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
  };
  return (
    <button ref={box} type={onClick ? 'button' : 'submit'} disabled={disabled} title={title} onClick={press} className={`${className} inline-grid shrink-0 place-items-center whitespace-nowrap disabled:opacity-40`}>
      <span className={`col-start-1 row-start-1 ${saved ? 'invisible' : ''}`}>{children}</span>
      <span aria-live="polite" className={`col-start-1 row-start-1 inline-flex items-center gap-1 ${saved ? '' : 'invisible'}`}>{saved && <><Check size={14} aria-hidden /> {done}</>}</span>
    </button>
  );
}
