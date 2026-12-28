import { useMemo, useSyncExternalStore } from 'react';
import { chosenIndices } from '@/marketIndices';
import { store } from '@/store';

const KEY = 'noobtrack-indices';
const listeners = new Set<() => void>();
const read = () => { try { return store.getItem(KEY) ?? ''; } catch { return ''; } };

export function chooseIndices(ids: string[]): void {
  try { store.setItem(KEY, JSON.stringify(ids)); } catch { return; }
  listeners.forEach((fn) => fn());
}

/** The indices chosen for the brown band, the same for the day and the week; whoever shows or reads them follows a change at once. */
export function useChosenIndices(): string[] {
  const raw = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, read);
  return useMemo(() => { try { return chosenIndices(raw ? JSON.parse(raw) : null); } catch { return chosenIndices(null); } }, [raw]);
}
