import type { Valuable, ValuableCategory } from '@/types';

/** What an object is (`Valuable.shelf`). The usual ones; the user can also write their own. On the page they are gathered by category (`familyOf`). */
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
/** Card games: everything about one stands in a single category, sorted inside by kind of product. */
export const POKEMON = 'Pokémon';
const GAMES: [RegExp, string][] = [[/\bpokemon\b/, POKEMON], [/\bone piece\b/, 'One Piece'], [/\blorcana\b/, 'Lorcana'], [/\byu-?gi-?oh\b/, 'Yu-Gi-Oh'], [/\bmagic\b/, 'Magic'], [/\bdragon ?ball\b/, 'Dragon Ball']];
/** Kinds of product of a card game. */
export const KINDS: readonly string[] = ['Display', 'Coffret Dresseur', 'Coffret', 'Boosters', 'Cartes'] satisfies Shelf[];
const PLURAL: Record<string, string> = { Display: 'Displays', 'Coffret Dresseur': 'Coffrets Dresseur', Coffret: 'Coffrets', Montre: 'Montres', Véhicule: 'Véhicules', Collection: 'Autres', Autre: 'Autres' };
/** « Montre » → « Montres », as a heading. */
export const plural = (shelf: string) => PLURAL[shelf] ?? shelf;
export const gameOf = (text: string) => GAMES.find(([re]) => re.test(plain(text)))?.[1];

type Placed = Pick<Valuable, 'name' | 'category' | 'shelf'>;
/** Category of the page: Pokémon (or the other game its name says), Montres, Or… or the one written by the user. */
export function familyOf(v: Placed): string {
  const s = shelfOf(v);
  if (KINDS.includes(s)) return gameOf(v.name) ?? POKEMON;
  if (s === 'Collection' && !v.shelf) return gameOf(v.name) ?? plural(s);
  return GAMES.find(([, name]) => plain(name) === plain(s))?.[1] ?? plural(s);
}
/** Kind of product inside a card game; elsewhere, the shelf itself. */
export function kindOf(v: Placed): string {
  const s = shelfOf(v);
  return KINDS.includes(s) || !GAMES.some(([, name]) => name === familyOf(v)) ? s : read(v.name, COLLECTION) ?? 'Collection';
}
/** « Pokémon · Display », « Montres ». */
export const placeOf = (v: Placed) => (KINDS.includes(kindOf(v)) ? `${familyOf(v)} · ${kindOf(v)}` : familyOf(v));
/** The objects of a category, kind by kind, in the order they come. */
export const byKind = (items: Valuable[]) => [...new Set(items.map(kindOf))].map((kind) => ({ kind, items: items.filter((v) => kindOf(v) === kind) }));
/** What the object is drawn as, also in a category named by the user. */
export const drawnAs = (v: Placed): Shelf => (categoryOf(kindOf(v)) ? (kindOf(v) as Shelf) : (kindOf({ ...v, shelf: undefined }) as Shelf));

const TINT: Record<string, string> = {
  Pokémon: '#e3b5d3', Autres: '#dcbf9f', Montres: '#8fc1d6', Or: '#f0c674', Véhicules: '#c4cf8f', Art: '#e8a98f',
};
const MORE = ['#9fd0c8', '#e9b8b0', '#b6cf9a', '#c3b8d8', '#e6d08c', '#a8c4e0'];
const sum = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const tintOf = (family: string): string => TINT[family] ?? MORE[sum(family) % MORE.length];
/** A hue of its own for each object, always the same. */
export const hueOf = (name: string): number => (sum(name) * 47) % 360;

/** Search without accents nor capitals: every word typed must be there. */
export function matches(v: Valuable, query: string): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean), text = plain(`${v.name} ${placeOf(v)} ${plural(shelfOf(v))} ${v.note ?? ''}`);
  return words.every((w) => text.includes(w));
}
