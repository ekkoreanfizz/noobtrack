import { currentUiZoom } from '@/uiZoom';

/** Movements of the cards: short, and none at all when Windows is set to show no animation. */
export const calm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export type Spot = { x: number; y: number };

/** Places of the elements inside the page, scrolling left out. */
export function spots(els: Map<string, Element[]>): Map<string, Spot> {
  const main = document.getElementById('main-scroll'), z = currentUiZoom();
  return new Map([...els].flatMap(([id, list]) => {
    if (!list[0]) return [];
    const r = list[0].getBoundingClientRect();
    return [[id, { x: r.left / z, y: r.top / z + (main?.scrollTop ?? 0) }] as const];
  }));
}

/** From its old place to the new one. */
export function glide(els: Element[], from: Spot, to: Spot): void {
  const x = from.x - to.x, y = from.y - to.y;
  if (calm() || Math.abs(x) + Math.abs(y) < 1) return;
  for (const el of els) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 340, easing: EASE });
}

export function appear(els: Element[]): void {
  if (calm()) return;
  for (const el of els) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
}

/** Fades out, then calls `done`; the returned function gives up (the card came back meanwhile). */
export function vanish(els: Element[], done: () => void): () => void {
  if (calm() || !els.length) { done(); return () => {}; }
  const all = els.map((el) => el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' }));
  all[0].onfinish = done;
  return () => { for (const a of all) { a.onfinish = null; a.cancel(); } };
}

/** Opens (or closes) a block in height; `done` once it is over. Nothing is cut off outside the movement. The returned function stops it. */
export function unfold(el: HTMLElement, open: boolean, done?: () => void): () => void {
  if (calm()) { done?.(); return () => {}; }
  const full = { height: `${el.offsetHeight}px`, opacity: 1 }, none = { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' };
  el.style.overflow = 'hidden';
  const a = el.animate(open ? [none, full] : [full, none], { duration: open ? 240 : 160, easing: EASE, fill: open ? 'none' : 'forwards' });
  a.onfinish = () => { el.style.overflow = ''; done?.(); };
  return () => { a.onfinish = null; a.cancel(); el.style.overflow = ''; };
}

/** A picture of `el` as it is now: typed text, drawings and scrolling included, nothing in it answers any more. */
function pictureOf(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  const pairs = <T extends Element>(sel: string) => [...el.querySelectorAll<T>(sel)].map((x, i) => [x, copy.querySelectorAll<T>(sel)[i]] as const);
  for (const [a, b] of pairs<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input:not([type=file]), textarea, select')) b.value = a.value;
  for (const [a, b] of pairs<HTMLCanvasElement>('canvas')) if (a.width && a.height) b.getContext('2d')?.drawImage(a, 0, 0);
  for (const f of copy.querySelectorAll('iframe')) f.removeAttribute('src');
  for (const x of [copy, ...copy.querySelectorAll('[role], [aria-label]')]) { x.removeAttribute('role'); x.removeAttribute('aria-label'); }
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.style.pointerEvents = 'none';
  return copy;
}

/**
 * What a box holds is about to be replaced (one screen for another): call before the change, then the returned function once it is made.
 * The old content slides out to one side, the new one comes in from the other, and the box goes to its new height. `box` must be `relative`.
 */
export function swap(box: HTMLElement | null, forward: boolean): () => void {
  if (!box || calm()) return () => {};
  const height = box.offsetHeight, old = pictureOf(box), x = forward ? 24 : -24;
  old.style.cssText = 'position:absolute;inset:0 0 auto;pointer-events:none';
  return () => {
    const next = [...box.children];
    box.append(old);
    old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-x}px)` }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
    for (const el of next) el.animate([{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE, delay: 60, fill: 'backwards' });
    // Cut at the bottom only: the ring around the field in use stays whole.
    const clipPath = 'inset(-8px -32px 0)';
    box.animate([{ height: `${height}px`, clipPath }, { height: `${box.offsetHeight}px`, clipPath }], { duration: 260, easing: EASE });
  };
}

/**
 * Lets a window or a message go softly: React takes it away at once, a picture of it fades out in its place.
 * To call as the component goes (cleanup of a layout effect), while it is still on the page.
 */
export function leaveSoftly(el: HTMLElement | null, slide = 10): void {
  if (!el || calm()) return;
  const inner = el.querySelector<HTMLElement>('[role=dialog]'), top = inner?.scrollTop ?? 0;
  const copy = pictureOf(el);
  queueMicrotask(() => {
    if (el.isConnected) return; // still there (React's double call in development)
    document.body.appendChild(copy);
    for (const x of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) x.style.animation = 'none';
    const box = inner ? copy.lastElementChild as HTMLElement : copy;
    if (inner) box.scrollTop = top;
    const base = getComputedStyle(box).transform.replace('none', '');
    if (inner) copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    box.animate([{ opacity: 1, transform: base || 'none' }, { opacity: 0, transform: `translateY(${slide}px) ${base}` }], { duration: 160, easing: 'ease-in', fill: 'forwards' })
      .onfinish = () => copy.remove();
  });
}

/**
 * One title for another in a sheet that stays open: a picture of the old content (`el`, about to go) covers its place until the new one
 * is drawn, then fades. Without it the page would go blank, then « Lecture… », then the chart. To call as the old content goes, like `leaveSoftly`.
 */
export function holdUntilDrawn(el: HTMLElement | null): void {
  const box = el?.parentElement;
  if (!el || !box || calm()) return;
  // Titles run through quickly: the picture already there stays, the one between the two was never drawn.
  const there = box.querySelector<HTMLElement>(':scope > [data-held="1"]'), copy = there ?? pictureOf(el), height = el.offsetHeight;
  if (!there) {
    copy.dataset.held = '1';
    copy.style.cssText = `position:absolute;inset:0 0 auto;height:${height}px;overflow:hidden;background:rgb(var(--bg-base));pointer-events:none;z-index:5`;
    for (const x of copy.querySelectorAll<HTMLElement>('*')) x.style.animation = 'none';
  }
  const turn = String(Number(copy.dataset.turn ?? 0) + 1), start = performance.now();
  copy.dataset.turn = turn;
  queueMicrotask(() => {
    if (el.isConnected || !box.isConnected) return;
    if (!there) { box.style.minHeight = `${height}px`; box.append(copy); }
    let calmFrames = 0;
    const look = () => {
      if (copy.dataset.turn !== turn || !copy.isConnected) return; // another title since
      const live = [...box.children].find((x) => x !== copy && !(x as HTMLElement).dataset.held);
      // The chart is what counts: the table of the competitors, under it, may come later. A few frames more for its labels.
      const drawn = live && (live.querySelector('.title-chart canvas') || (!live.querySelector('[data-loading]') && (live as HTMLElement).offsetHeight > 60));
      calmFrames = drawn ? calmFrames + 1 : 0;
      if (calmFrames < 6 && performance.now() - start < 600) { requestAnimationFrame(look); return; }
      copy.dataset.held = '0';
      box.style.minHeight = '';
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }).onfinish = () => copy.remove();
    };
    requestAnimationFrame(look);
  });
}
