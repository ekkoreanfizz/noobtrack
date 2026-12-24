import { store } from '@/store';
import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

/**
 * Sorting a table by clicking its column titles. A text column starts from A to Z, a number column from
 * the biggest; a second click reverses. With `allowNone`, a third click goes back to the usual order.
 * The choice is remembered for each table (`id`).
 */
export type SortDir = 'asc' | 'desc';
export type Sort<K extends string> = { key: K; dir: SortDir } | null;
type Val = string | number | null | undefined;

const STORE = 'noobtrack-tri-';
const load = <K extends string>(id: string, keys: readonly K[]): Sort<K> | undefined => {
  try {
    const raw = store.getItem(STORE + id);
    if (raw === null) return undefined;
    const s = JSON.parse(raw) as Sort<K>;
    return s === null || (keys.includes(s.key) && (s.dir === 'asc' || s.dir === 'desc')) ? s : undefined;
  } catch { return undefined; }
};

export function useSort<C extends Record<string, 'text' | 'number'>>(id: string, cols: C, initial: Sort<keyof C & string>, allowNone = false) {
  type K = keyof C & string;
  const keys = Object.keys(cols) as K[];
  const [sort, setSort] = useState<Sort<K>>(() => load(id, keys) ?? initial);
  const toggle = (key: K) => {
    const first: SortDir = cols[key] === 'text' ? 'asc' : 'desc';
    let next: Sort<K>;
    if (!sort || sort.key !== key) next = { key, dir: first };
    else if (sort.dir === first) next = { key, dir: first === 'asc' ? 'desc' : 'asc' };
    else next = allowNone ? null : { key, dir: first };
    setSort(next);
    try { store.setItem(STORE + id, JSON.stringify(next)); } catch { /* not kept */ }
  };
  const apply = <T,>(list: readonly T[], get: (item: T, key: K) => Val): T[] => sortBy(list, sort, get);
  return { sort, toggle, apply };
}

/** Sorted copy; empty values always last. */
export function sortBy<T, K extends string>(list: readonly T[], sort: Sort<K>, get: (item: T, key: K) => Val): T[] {
  if (!sort) return [...list];
  const m = sort.dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = get(a, sort.key), y = get(b, sort.key);
    const ex = x === null || x === undefined || x === '', ey = y === null || y === undefined || y === '';
    if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * m;
    return String(x).localeCompare(String(y), 'fr', { numeric: true, sensitivity: 'base' }) * m;
  });
}

/** A column title that sorts the table when clicked. */
export function SortTh<K extends string>({ k, label, sort, onSort, right, className = '', title }: {
  k: K; label: ReactNode; sort: Sort<K>; onSort: (k: K) => void; right?: boolean; className?: string; title?: string;
}) {
  const on = sort?.key === k;
  const Icon = !on ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  const how = on ? (sort.dir === 'asc' ? 'croissant' : 'décroissant') : null;
  return (
    <th className={className} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)}
        title={`${title ? `${title}\n` : ''}${how ? `Trié par ordre ${how} : cliquer pour inverser` : 'Cliquer pour trier'}`}
        className={`group inline-flex items-center gap-1 rounded hover:text-ink ${right ? 'flex-row-reverse' : ''} ${on ? 'text-ink' : ''}`}>
        <span>{label}</span>
        <Icon aria-hidden className={`h-3 w-3 shrink-0 ${on ? '' : 'opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60'}`} />
      </button>
    </th>
  );
}
