import { useEffect, useSyncExternalStore } from 'react';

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

/** The user's own zoom, in % of the automatic one (− / + at the bottom of the menu). Kept on this computer.
 *  130 at most: beyond, most titles of the cards are cut. */
const KEY = 'noobtrack-zoom';
export const ZOOM_STEPS = [70, 80, 90, 100, 110, 120, 130];
const listeners = new Set<() => void>();

export function readUserZoom(): number {
  try { const v = Number(localStorage.getItem(KEY)); return ZOOM_STEPS.includes(v) ? v : 100; } catch { return 100; }
}

/** The next step up (`dir` 1) or down (-1), or the same one at the end of the scale. */
export function nextZoom(now: number, dir: 1 | -1): number {
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, ZOOM_STEPS.indexOf(now) + dir))] ?? 100;
}

const zoomNow = () => Math.round(uiZoomFor(window.innerWidth, window.innerHeight) * readUserZoom()) / 100;

/** True when the window, once zoomed, is at least `px` tall. Worked out here, not read on <html>: the zoom is set after the first render. */
export function useTallWindow(px: number): boolean {
  return useSyncExternalStore((fn) => { window.addEventListener('resize', fn); return () => window.removeEventListener('resize', fn); }, () => window.innerHeight / zoomNow() >= px);
}

/** True when the window, once zoomed, is at least `px` wide. */
export const roomyWindow = (px: number) => window.innerWidth / zoomNow() >= px;

function applyZoom(): void {
  const el = document.documentElement;
  const z = String(zoomNow());
  el.style.setProperty('zoom', z);
  el.style.setProperty('--ui-zoom', z);
}

export function setUserZoom(pct: number): void {
  try { localStorage.setItem(KEY, String(pct)); } catch { return; }
  applyZoom();
  listeners.forEach((fn) => fn());
  // Charts and menus measure themselves again as after a window resize.
  window.dispatchEvent(new Event('resize'));
}

export function useUserZoom(): number {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, readUserZoom);
}

/** Applies the zoom to the page (`zoom` on <html>, `--ui-zoom` for heights in `vh`) and follows the window size. */
export function useUiZoom(): void {
  useEffect(() => {
    applyZoom();
    window.addEventListener('resize', applyZoom);
    return () => window.removeEventListener('resize', applyZoom);
  }, []);
}

/** The zoom in force (1 when none): to turn screen positions (getBoundingClientRect, clientX…) into CSS pixels. */
export function currentUiZoom(): number {
  const z = Number(document.documentElement.style.getPropertyValue('--ui-zoom'));
  return z > 0 ? z : 1;
}
