/** Rayons et catégories des objets de valeur, proposés d'après le nom. Objets inventés. */
import { byKind, categoryOf, drawnAs, familyOf, guessShelf, hueOf, kindOf, matches, placeOf, shelfOf } from '@/shelves';
import { priceDate } from '@/components/valuables/words';
import type { Valuable } from '@/types';

let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log(`KO ${n} : ${JSON.stringify(got)} au lieu de ${JSON.stringify(want)}`); } };
const v = (name: string, o: Partial<Valuable> = {}): Valuable => ({ id: name, name, category: 'Collection', purchasePrice: 0, estimates: [], ...o });

for (const [name, shelf] of [['Display Forêt', 'Display'], ['Display boosters Lune', 'Display'], ['Boîte de 36 boosters', 'Display'], ['ETB Aurore', 'Coffret Dresseur'], ['Coffret Dresseur Élite', 'Coffret Dresseur'],
  ['Coffret Dragon', 'Coffret'], ['Bundle Orage', 'Coffret'], ['Booster Orage', 'Boosters'], ['Carte Hibou PSA 10', 'Cartes'], ['Montre de plongée', 'Montre'], ['Pièce d’or 20 francs', 'Or'], ['Lingotin 10 g', 'Or'],
  ['Moto 125', 'Véhicule'], ['Tableau marine', 'Art'], ['Boîte à musique', 'Collection'], ['Coffret Or et Nacre', 'Coffret'], ['Figurine d’Orion', 'Collection'], ['', 'Collection']] as const) eq(`rayon proposé : ${name}`, guessShelf(name), shelf);
eq('le choix de l’utilisateur gagne', shelfOf(v('Display Forêt', { shelf: 'Salon' })), 'Salon');
eq('un rayon à soi garde le dessin du nom', drawnAs(v('Display Forêt', { shelf: 'Salon' })), 'Display');
eq('la catégorie choisie avant 1.9.31 est gardée', shelfOf(v('Coffret ancien', { category: 'Art' })), 'Art');
eq('l’or reste de l’or', [shelfOf(v('Napoléon', { category: 'Or / métal physique' })), categoryOf('Or')], ['Or', 'Or / métal physique']);
eq('rayon à soi : pas de catégorie', categoryOf('Salon'), undefined);
eq('même teinte à chaque fois', hueOf('Display Forêt') === hueOf('Display Forêt') && hueOf('Display Forêt') !== hueOf('Display Lune'), true);
eq('recherche sans accents, tous les mots', [matches(v('Display Forêt Boréale'), 'foret disp'), matches(v('Display Forêt'), 'foret lune'), matches(v('ETB Aurore'), 'dresseur'), matches(v('X'), '  ')], [true, false, true, true]);
for (const [name, o, family, kind] of [['Display Forêt', {}, 'Pokémon', 'Display'], ['ETB Aurore', {}, 'Pokémon', 'Coffret Dresseur'], ['Figurine Pokemon', {}, 'Pokémon', 'Collection'], ['Display One Piece', {}, 'One Piece', 'Display'],
  ['Lampe magic', {}, 'Magic', 'Collection'], ['Montre de plongée', { category: 'Montre' }, 'Montres', 'Montre'], ['Boîte à musique', {}, 'Autres', 'Collection'], ['Vieux meuble', { category: 'Autre' }, 'Autres', 'Autre'],
  ['Display Forêt', { shelf: 'Salon' }, 'Salon', 'Salon'], ['Display Forêt', { shelf: 'pokemon' }, 'Pokémon', 'Display'], ['Hibou', { shelf: 'Cartes' }, 'Pokémon', 'Cartes'], ['Hibou', { shelf: 'Pokémon' }, 'Pokémon', 'Collection'],
  ['Affiche Pokémon', { shelf: 'Collection' }, 'Autres', 'Collection'], ['Moto 125', { category: 'Véhicule' }, 'Véhicules', 'Véhicule']] as [string, Partial<Valuable>, string, string][]) eq(`catégorie : ${name} ${JSON.stringify(o)}`, [familyOf(v(name, o)), kindOf(v(name, o))], [family, kind]);
eq('dessin d’un objet Pokémon sans type', [drawnAs(v('Hibou', { shelf: 'Pokémon' })), drawnAs(v('Display A', { shelf: 'Pokémon' }))], ['Collection', 'Display']);
eq('écrit dans la fiche', [placeOf(v('Display A')), placeOf(v('Hibou', { shelf: 'Pokémon' })), placeOf(v('Moto', { category: 'Véhicule' }))], ['Pokémon · Display', 'Pokémon', 'Véhicules']);
eq('rangés par type, dans l’ordre', byKind([v('ETB A'), v('Display A'), v('ETB B')]).map((k) => [k.kind, k.items.map((x) => x.name)]), [['Coffret Dresseur', ['ETB A', 'ETB B']], ['Display', ['Display A']]]);
eq('chercher « pokemon »', matches(v('ETB Aurore'), 'pokemon'), true);
const y = new Date().getFullYear();
eq('mois du prix', [priceDate(v('a', { estimates: [{ date: `${y}-03-10`, value: 1 }] })), priceDate(v('a', { estimates: [{ date: `${y}-08-10`, value: 1 }] })), priceDate(v('a', { estimates: [{ date: '2020-10-01', value: 1 }] })), priceDate(v('a'))], ['prix de mars', 'prix d’août', 'prix d’octobre 2020', 'prix à indiquer']);
console.log(`rayons et catégories : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
