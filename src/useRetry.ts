import { useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set<() => void>();
/** Asks every reading of the page that depends on `useRetry` again: one click is enough when several cards failed together. */
export const retryAll = () => { count += 1; listeners.forEach((f) => f()); };
/** Goes up at each « Réessayer »: to be put in the dependencies of the effect that reads. */
export const useRetry = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => count);
