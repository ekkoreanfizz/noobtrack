import { useEffect, useRef, useState } from 'react';
import { eur0 } from '@/format';
import { calm } from '@/motion';

const TIME = 450;

/** A large amount: when it changes (« actualiser »), it goes from the old figure to the new one, with a short glow. Never from zero. */
export default function Amount({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [way, setWay] = useState<'up' | 'down' | null>(null);
  const now = useRef(value);
  useEffect(() => {
    const from = now.current;
    if (Math.round(from) === Math.round(value) || calm()) { now.current = value; setShown(value); return; }
    setWay(value > from ? 'up' : 'down');
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / TIME));
      now.current = k === 1 ? value : from + (value - from) * (1 - (1 - k) ** 3);
      setShown(now.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A hidden window draws nothing: the right figure must be there all the same.
    const end = window.setTimeout(() => { cancelAnimationFrame(frame); now.current = value; setShown(value); }, TIME + 80);
    const off = window.setTimeout(() => setWay(null), 950);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(end); window.clearTimeout(off); };
  }, [value]);
  return <span className={way ? `amount-${way}` : undefined}>{eur0(shown)}</span>;
}
