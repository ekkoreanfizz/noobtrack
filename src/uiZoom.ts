import { useEffect } from 'react';

/** Window width (CSS pixels at zoom 1) the pages were drawn for. */
export const DESIGN_WIDTH = 1440;

/**
 * Zoom of the whole app for a window of `w` × `h` CSS pixels, so that it fills a big screen and still fits
 * a small one: in proportion to the width, held back by the height (a wide, low window would make the
 * pages too tall), between 0.8 and 1.4, rounded to 0.05 so a small resize does not move everything.
 */
export function uiZoomFor(w: number, h: number): number {
  if (!(w > 0) || !(h > 0)) return 1;
  const z = Math.min(w / DESIGN_WIDTH, h / 820);
  return Math.round(Math.min(1.4, Math.max(0.8, z)) * 20) / 20;
}

/** Applies the zoom to the page (`zoom` on <html>, `--ui-zoom` for heights in `vh`) and follows the window size. */
export function useUiZoom(): void {
  useEffect(() => {
    const el = document.documentElement;
    const apply = () => {
      const z = uiZoomFor(window.innerWidth, window.innerHeight);
      el.style.setProperty('zoom', String(z));
      el.style.setProperty('--ui-zoom', String(z));
    };
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, []);
}

/** The zoom in force (1 when none): to turn screen positions (getBoundingClientRect, clientX…) into CSS pixels. */
export function currentUiZoom(): number {
  const z = Number(document.documentElement.style.getPropertyValue('--ui-zoom'));
  return z > 0 ? z : 1;
}
