/** Versions à essayer de la liste des titres : a = colonne fixe, b = le nom ouvre la liste, 0 = aujourd'hui. */
export const essai = () => localStorage.getItem('essai-liste') ?? 'a';
import { useEffect, useState } from 'react';
const KEY = 'noobtrack-colonne-repliee', SAID = 'noobtrack-colonne';
/** The column put away, the same for the page and every sheet, kept from one visit to the next. */
export function useFolded(): [boolean, (v: boolean) => void] {
  const read = () => localStorage.getItem(KEY) === '1';
  const [folded, setFolded] = useState(read);
  useEffect(() => { const h = () => setFolded(read()); window.addEventListener(SAID, h); return () => window.removeEventListener(SAID, h); }, []);
  return [folded, (v) => { localStorage.setItem(KEY, v ? '1' : '0'); window.dispatchEvent(new Event(SAID)); }];
}
