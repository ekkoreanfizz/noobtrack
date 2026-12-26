import { calm } from '@/motion';
import { currentUiZoom } from '@/uiZoom';

/**
 * « Enregistrer » answers where it was pressed: once its window or its form has closed, « ✓ Enregistré » stands in its place for a second.
 * One listener for the whole app. Nothing when something else already answers (« Achat noté · Annuler ») or when the form stays open on a mistake.
 */
function onClick(e: MouseEvent): void {
  const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('button.btn-primary');
  if (!btn || btn.disabled || !/^Enregistrer/.test(btn.textContent?.trim() ?? '')) return;
  const r = btn.getBoundingClientRect(), bars = document.querySelectorAll('[role=status].toast-in').length;
  window.setTimeout(() => {
    if (btn.isConnected || document.querySelectorAll('[role=status].toast-in').length > bars) return;
    const z = currentUiZoom(), mark = document.createElement('div');
    mark.setAttribute('role', 'status');
    mark.dataset.saved = '';
    mark.className = 'fixed z-[70] whitespace-nowrap rounded-full bg-gain px-4 py-2 text-[13px] font-semibold text-white shadow-lg';
    mark.style.pointerEvents = 'none';
    mark.textContent = '✓ Enregistré';
    document.body.append(mark);
    const w = mark.offsetWidth, left = Math.max(8, Math.min(window.innerWidth / z - w - 8, (r.left + r.width / 2) / z - w / 2));
    Object.assign(mark.style, { left: `${left}px`, top: `${r.top / z}px` });
    if (!calm()) mark.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.12 }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, transform: 'none', offset: 0.85 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
    window.setTimeout(() => mark.remove(), 1300);
  }, 60);
}

/** Called once, with the app. */
export function startSavedMarks(): () => void {
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
