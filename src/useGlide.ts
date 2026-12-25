import { useLayoutEffect, useRef, type RefObject } from 'react';
import { appear, calm, glide, type Spot } from '@/motion';
import { currentUiZoom } from '@/uiZoom';

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** A line taken away slides out over its old place while the others close up. */
function slideOut(box: HTMLElement, el: HTMLElement, at: Spot, w: number, h: number) {
  let ghost = el.cloneNode(true) as HTMLElement;
  if (ghost instanceof HTMLTableRowElement) {
    // A row alone has no columns: it keeps the widths of the ones still there.
    const table = box.querySelector('table');
    const kept = table?.querySelector('tbody tr[data-glide]')?.children;
    if (!table || !kept) return;
    [...ghost.children].forEach((c, i) => { (c as HTMLElement).style.width = `${(kept[i] as HTMLElement | undefined)?.offsetWidth ?? 0}px`; });
    const alone = document.createElement('table'), body = document.createElement('tbody');
    alone.className = table.className;
    alone.style.tableLayout = 'fixed';
    alone.style.minWidth = '0';
    body.append(ghost); alone.append(body);
    ghost = alone;
  }
  for (const x of [ghost, ...ghost.querySelectorAll('[data-glide], [role], [aria-label], [id]')]) for (const a of ['data-glide', 'role', 'aria-label', 'id']) x.removeAttribute(a);
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, { position: 'absolute', left: `${at.x}px`, top: `${at.y}px`, width: `${w}px`, height: `${h}px`, margin: '0', pointerEvents: 'none' });
  box.append(ghost);
  ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(40px)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).onfinish = () => ghost.remove();
}

/**
 * Lines or cards of a list, each with `data-glide={id}`: when `order` changes (sorted, filtered, added, removed) every one goes
 * from its old place to the new one, a new one appears, one taken away slides out. `box` must be positioned (`relative`).
 * `quiet`: what goes away just goes (search, filter).
 */
export function useGlide(box: RefObject<HTMLElement>, order: string, quiet = false): void {
  const was = useRef<{ order: string; width: number; at: Map<string, { el: HTMLElement; spot: Spot; w: number; h: number }> } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) { was.current = null; return; }
    const lines = [...el.querySelectorAll<HTMLElement>('[data-glide]')], old = was.current;
    const moves = old !== null && old.order !== order;
    const running = lines.flatMap((x) => x.getAnimations().filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)));
    if (!moves && running.length) return; // the places are read again once everything stands still
    for (const a of running) a.cancel();
    const z = currentUiZoom(), b = el.getBoundingClientRect();
    const at = new Map(lines.map((x) => {
      const r = x.getBoundingClientRect();
      return [x.dataset.glide!, { el: x, spot: { x: (r.left - b.left) / z + el.scrollLeft, y: (r.top - b.top) / z + el.scrollTop }, w: r.width / z, h: r.height / z }];
    }));
    was.current = { order, width: b.width, at };
    if (!moves || calm() || Math.abs(old.width - b.width) > 2) return;
    // A line inside a card that moves too (an object on its shelf) only makes its own way.
    const card = (x: HTMLElement) => x.parentElement?.closest<HTMLElement>('[data-glide]')?.dataset.glide;
    for (const [id, now] of at) {
      const before = old.at.get(id), inside = card(now.el), was0 = inside && old.at.get(inside)?.spot, is0 = inside && at.get(inside)?.spot;
      if (before) glide([now.el], was0 && is0 ? { x: before.spot.x - was0.x + is0.x, y: before.spot.y - was0.y + is0.y } : before.spot, now.spot);
      else if (!inside || old.at.has(inside)) appear([now.el]);
    }
    // A list shortened at once (« Réduire ») is not a deletion.
    if (!quiet && [...old.at.keys()].filter((id) => !at.has(id)).length <= 3) for (const [id, gone] of old.at) {
      const inside = card(gone.el);
      if (!at.has(id) && !(inside && !at.has(inside))) slideOut(el, gone.el, gone.spot, gone.w, gone.h);
    }
  });
}

/** What is shown changes for the next (or previous) one: it comes in from that side. */
export function useSlideIn(box: RefObject<HTMLElement>, step: number): void {
  const was = useRef(step);
  useLayoutEffect(() => {
    if (was.current === step) return;
    const dir = step > was.current ? 1 : -1;
    was.current = step;
    if (!calm()) box.current?.animate([{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
  }, [box, step]);
}
