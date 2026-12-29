import { EUROPE_UNDETAILED } from '@/exposure';
/** Countries of the app (names as in exposure.ts) on the world map, and their continent. */
/** The app's country names → ISO 3166 numeric codes used by world-atlas (checked against the file). */
export const ISO: Record<string, string> = {
  France: '250', 'États-Unis': '840', Allemagne: '276', 'Pays-Bas': '528', 'Royaume-Uni': '826', Suisse: '756', Italie: '380',
  Espagne: '724', Belgique: '056', Irlande: '372', Luxembourg: '442', Suède: '752', Danemark: '208', Norvège: '578', Finlande: '246',
  Autriche: '040', Portugal: '620', Pologne: '616', Grèce: '300', Canada: '124', Japon: '392', Australie: '036', Chine: '156',
  Taïwan: '158', 'Corée du Sud': '410', Inde: '356', Brésil: '076', Mexique: '484', 'Afrique du Sud': '710', 'Arabie saoudite': '682',
  'Émirats arabes unis': '784', Malaisie: '458', Thaïlande: '764', Indonésie: '360',
  Israël: '376', 'Nouvelle-Zélande': '554', Koweït: '414', Qatar: '634', Chili: '152', Hongrie: '348', Turquie: '792', Pérou: '604', Philippines: '608', Tchéquie: '203', Colombie: '170', Égypte: '818',
};

/** Continent of each country of the map, for the bar under it. */
const CONTINENT: Record<string, string> = {
  'États-Unis': 'Amérique du Nord', Canada: 'Amérique du Nord', Mexique: 'Amérique latine', Brésil: 'Amérique latine',
  Japon: 'Asie-Pacifique', Australie: 'Asie-Pacifique', Chine: 'Asie-Pacifique', Taïwan: 'Asie-Pacifique', 'Corée du Sud': 'Asie-Pacifique', Inde: 'Asie-Pacifique',
  Malaisie: 'Asie-Pacifique', Thaïlande: 'Asie-Pacifique', Indonésie: 'Asie-Pacifique',
  'Afrique du Sud': 'Afrique, Moyen-Orient', 'Arabie saoudite': 'Afrique, Moyen-Orient', 'Émirats arabes unis': 'Afrique, Moyen-Orient',
  Israël: 'Afrique, Moyen-Orient', Koweït: 'Afrique, Moyen-Orient', Qatar: 'Afrique, Moyen-Orient', Turquie: 'Afrique, Moyen-Orient', Égypte: 'Afrique, Moyen-Orient',
  'Nouvelle-Zélande': 'Asie-Pacifique', Philippines: 'Asie-Pacifique', Chili: 'Amérique latine', Pérou: 'Amérique latine', Colombie: 'Amérique latine',
};
export const continentOf = (c: string) => (CONTINENT[c] ?? (ISO[c] || c === EUROPE_UNDETAILED ? 'Europe' : 'Autres'));
