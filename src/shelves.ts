import type { Valuable, ValuableCategory } from '@/types';

/** « Rayons » of the showcase. The usual ones; the user can also write their own. */
export const SHELVES = ['Display', 'Coffret Dresseur', 'Coffret', 'Boosters', 'Cartes', 'Collection', 'Montre', 'Or', 'Véhicule', 'Art', 'Autre'] as const;
export type Shelf = (typeof SHELVES)[number];

const CATEGORY: Record<Shelf, ValuableCategory> = {
  Display: 'Collection', 'Coffret Dresseur': 'Collection', Coffret: 'Collection', Boosters: 'Collection', Cartes: 'Collection', Collection: 'Collection',
  Montre: 'Montre', Or: 'Or / métal physique', Véhicule: 'Véhicule', Art: 'Art', Autre: 'Autre',
};
/** Category behind a usual shelf; undefined for one written by the user. */
export const categoryOf = (shelf: string): ValuableCategory | undefined => CATEGORY[shelf as Shelf];

// Words read in the name, without accents. The first that matches wins: « display » before « booster », « coffret dresseur » before « coffret ».
const COLLECTION: [RegExp, Shelf][] = [
  [/\bdisplays?\b|\bboite de (\d+ )?boosters?\b|\bbooster box\b/, 'Display'],
  [/\bdresseurs?\b|\betb\b|\belite trainer\b/, 'Coffret Dresseur'],
  [/\bcoffrets?\b|\bbundles?\b|\bupc\b|\bvalisettes?\b|\bpokebox\b|\btins?\b/, 'Coffret'],
  [/\bboosters?\b|\bblisters?\b|\b(duo|tri)pack\b/, 'Boosters'],
  [/\bcartes?\b|\bpsa ?\d+\b|\bpca ?\d+\b/, 'Cartes'],
];
const OTHERS: [RegExp, Shelf][] = [
  [/\bmontres?\b|\bchrono(graphe)?s?\b/, 'Montre'],
  [/\blingots?\b|\blingotins?\b|\bnapoleons?\b|\bkrugerrands?\b|\bpieces? (d['’ ]?or|d['’ ]?argent)\b|\b\d+ francs or\b|\bonces? d['’ ]?(or|argent)\b/, 'Or'],
  [/\bvoitures?\b|\bmotos?\b|\bscooters?\b|\bvelos?\b/, 'Véhicule'],
  [/\btableaux?\b|\bsculptures?\b|\blithographies?\b|\bpeintures?\b/, 'Art'],
];
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const read = (name: string, rules: [RegExp, Shelf][]) => rules.find(([re]) => re.test(plain(name)))?.[1];

/** Shelf proposed for a new object, from its name. */
export const guessShelf = (name: string): Shelf => read(name, COLLECTION) ?? read(name, OTHERS) ?? 'Collection';

const OWN: Record<ValuableCategory, Shelf> = { Collection: 'Collection', Montre: 'Montre', 'Or / métal physique': 'Or', Véhicule: 'Véhicule', Art: 'Art', Autre: 'Autre' };
/** Shelf where an object stands: the user's, else its category (and, inside a collection, its name). */
export const shelfOf = (v: Pick<Valuable, 'name' | 'category' | 'shelf'>): string => v.shelf || (v.category === 'Collection' && read(v.name, COLLECTION)) || OWN[v.category] || 'Autre';
/** What the object is drawn as, also on a shelf named by the user. */
export const drawnAs = (v: Pick<Valuable, 'name' | 'category' | 'shelf'>): Shelf => (categoryOf(shelfOf(v)) ? (shelfOf(v) as Shelf) : (shelfOf({ ...v, shelf: undefined }) as Shelf));

const TINT: Record<Shelf, string> = {
  Display: '#e3b5d3', 'Coffret Dresseur': '#e8a98f', Coffret: '#b9c6e8', Boosters: '#c8b5e3', Cartes: '#a9d3c1', Collection: '#dcbf9f', Montre: '#8fc1d6', Or: '#f0c674', Véhicule: '#c4cf8f', Art: '#e6c3a0', Autre: '#e8d5c0',
};
const MORE = ['#9fd0c8', '#e9b8b0', '#b6cf9a', '#c3b8d8', '#e6d08c', '#a8c4e0'];
const sum = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const tintOf = (shelf: string): string => TINT[shelf as Shelf] ?? MORE[sum(shelf) % MORE.length];
/** A hue of its own for each object, always the same. */
export const hueOf = (name: string): number => (sum(name) * 47) % 360;

/** Search without accents nor capitals: every word typed must be there. */
export function matches(v: Valuable, query: string): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean), text = plain(`${v.name} ${shelfOf(v)} ${v.note ?? ''}`);
  return words.every((w) => text.includes(w));
}
