import { createContext, useEffect, useState } from 'react';
import { store } from '@/store';
import { roomyWindow } from '@/uiZoom';

const KEY = 'noobtrack-colonne-titres', SAID = 'noobtrack:title-column';
const open = () => { let kept: string | null = null; try { kept = store.getItem(KEY); } catch { /* storage refused */ } return kept === null ? roomyWindow(1600) : kept === '1'; };

/** The column of titles, open or put away: the same for « Mes titres » and every sheet, kept on this computer; at first, open when the window has room for it. */
export function useTitleColumn(): [boolean, (v: boolean) => void] {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    const said = (e: Event) => setShown((e as CustomEvent<boolean>).detail);
    window.addEventListener(SAID, said);
    return () => window.removeEventListener(SAID, said);
  }, []);
  return [shown, (v) => { try { store.setItem(KEY, v ? '1' : '0'); } catch { /* kept until the app closes */ } window.dispatchEvent(new CustomEvent(SAID, { detail: v })); }];
}

/** What the open sheet says to the column of the page « Mes titres »: its title, and how to go to another one. */
export interface SheetInColumn { at: string; failed: boolean; pick: (key: string) => void }
/** Given by « Mes titres », which keeps its own column beside its sheets. Null on the other pages: the sheet brings the column. */
export const PageColumn = createContext<((s: SheetInColumn | null) => void) | null>(null);
