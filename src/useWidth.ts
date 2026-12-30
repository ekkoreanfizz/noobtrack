import { useEffect, useState } from 'react';

/** Width of a block in the page's own pixels: a drawing made at that width keeps the text sizes of the app at every zoom. */
export function useWidth(start: number): [(el: HTMLElement | null) => void, number] {
  const [el, setEl] = useState<HTMLElement | null>(null), [w, setW] = useState(start);
  useEffect(() => {
    if (!el) return;
    const read = () => { if (el.clientWidth) setW(el.clientWidth); };
    const ro = new ResizeObserver(read);
    ro.observe(el); read();
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}
