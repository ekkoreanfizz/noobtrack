import type { AppState } from '@/types';

/**
 * "Annuler" after a deletion: the page passes the state as it was just before, the app shows
 * a bar for a few seconds, and a click puts that state back.
 */
export const UNDO_EVENT = 'noobtrack:undo-offer';
export interface UndoOffer { label: string; before: AppState }

export function offerUndo(label: string, before: AppState) {
  window.dispatchEvent(new CustomEvent<UndoOffer>(UNDO_EVENT, { detail: { label, before } }));
}
