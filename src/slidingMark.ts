import { calm } from '@/motion';
import { currentUiZoom } from '@/uiZoom';

/**
 * Tabs, periods and other « one among several » buttons: the mark of the choice slides from one to the other.
 * One listener for the whole app: it looks at the group before and after the click, whatever component draws it.
 */
const GROUPS = '[role=tablist], [role=radiogroup], [role=group]';
const CHOSEN = '[aria-selected=true], [aria-checked=true], [aria-pressed=true]';
const chosen = (g: Element): HTMLElement | null => { const l = g.querySelectorAll<HTMLElement>(CHOSEN); return l.length === 1 ? l[0] : null; };
const clear = (c: string) => c === 'transparent' || /, 0\)$/.test(c);

function slide(group: HTMLElement, to: HTMLElement, from: DOMRect, was: DOMRect, look: { background: string; border: string; radius: string; shadow: string }): void {
  const z = currentUiZoom(), g = group.getBoundingClientRect(), t = to.getBoundingClientRect();
  /* Each measured with the group where it was then: the click may have moved the page. */
  const at = (r: DOMRect, g: DOMRect) => ({ left: `${(r.left - g.left) / z - group.clientLeft + group.scrollLeft}px`, top: `${(r.top - g.top) / z - group.clientTop + group.scrollTop}px`, width: `${r.width / z}px`, height: `${r.height / z}px` });
  const mark = document.createElement('i');
  mark.setAttribute('aria-hidden', 'true');
  Object.assign(mark.style, { position: 'absolute', zIndex: '-1', boxSizing: 'border-box', pointerEvents: 'none', background: look.background, borderBottom: look.border, borderRadius: look.radius, boxShadow: look.shadow, ...at(t, g) });
  const before = { position: group.style.position, isolation: group.style.isolation };
  if (getComputedStyle(group).position === 'static') group.style.position = 'relative';
  group.style.isolation = 'isolate';
  group.appendChild(mark);
  const time = { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
  // The chosen button shows its own mark again once the moving one has arrived.
  const none = { backgroundColor: 'transparent', borderBottomColor: 'transparent', boxShadow: 'none' };
  to.animate([none, none], { duration: time.duration });
  mark.animate([at(from, was), at(t, g)], time).onfinish = () => { mark.remove(); Object.assign(group.style, before); };
}

function onClick(e: MouseEvent): void {
  const btn = (e.target as Element | null)?.closest<HTMLElement>('[role=tab], [role=radio], button[aria-pressed]');
  const group = btn?.closest<HTMLElement>(GROUPS), old = group && chosen(group);
  if (!btn || !group || !old || old === btn || calm()) return;
  const s = getComputedStyle(old), from = old.getBoundingClientRect(), was = group.getBoundingClientRect();
  const look = { background: s.backgroundColor, border: s.borderBottom, radius: s.borderRadius, shadow: s.boxShadow };
  // Large choices (cards) and buttons with a colour of their own have no mark to move.
  if (from.height > 60 || btn.style.background || (clear(look.background) && !(parseFloat(s.borderBottomWidth) > 0 && !clear(s.borderBottomColor)))) return;
  const name = group.getAttribute('aria-label'), role = group.getAttribute('role');
  requestAnimationFrame(() => {
    // The page may have drawn the group again (the tabs of « Marché » are three pages).
    const g = group.isConnected ? group : [...document.querySelectorAll<HTMLElement>(`[role=${role}]`)].find((x) => name && x.getAttribute('aria-label') === name);
    const to = g && chosen(g);
    if (g && to && to !== old && !g.querySelector(':scope > i[aria-hidden]')) slide(g, to, from, was, look);
  });
}

/** Called once, with the app. */
export function startSlidingMarks(): () => void {
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
