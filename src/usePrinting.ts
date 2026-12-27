import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

/** True while the page is printed: a chart then takes a fixed width (a responsive one keeps the screen's). */
export function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // Drawn at once: the page is printed as soon as the event ends, before React's usual update.
    const on = () => flushSync(() => setPrinting(true)), off = () => setPrinting(false);
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); };
  }, []);
  return printing;
}
