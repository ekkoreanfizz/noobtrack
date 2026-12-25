import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { exposureOf, isFund, UNKNOWN } from '@/exposure';

/** Yahoo's industries in French: the sub-sector of a share. One that is not here is shown as « Autre activité ». */
export const INDUSTRIES: Record<string, string> = {
  'Specialty Chemicals': 'Chimie de spécialité', 'Gold': 'Or', 'Building Materials': 'Matériaux de construction', 'Copper': 'Cuivre', 'Steel': 'Acier',
  'Agricultural Inputs': 'Engrais et semences', 'Chemicals': 'Chimie', 'Other Industrial Metals & Mining': 'Mines et métaux', 'Lumber & Wood Production': 'Bois', 'Aluminum': 'Aluminium',
  'Other Precious Metals & Mining': 'Métaux précieux', 'Coking Coal': 'Charbon', 'Paper & Paper Products': 'Papier', 'Silver': 'Argent (métal)', 'Advertising Agencies': 'Publicité',
  'Broadcasting': 'Télévision et radio', 'Electronic Gaming & Multimedia': 'Jeux vidéo', 'Entertainment': 'Divertissement', 'Internet Content & Information': 'Internet et réseaux sociaux',
  'Publishing': 'Édition', 'Telecom Services': 'Télécoms', 'Apparel Manufacturing': 'Vêtements', 'Apparel Retail': 'Magasins de vêtements', 'Auto & Truck Dealerships': 'Vente de voitures',
  'Auto Manufacturers': 'Constructeurs automobiles', 'Auto Parts': 'Équipementiers automobiles', 'Department Stores': 'Grands magasins',
  'Footwear & Accessories': 'Chaussures et accessoires', 'Furnishings, Fixtures & Appliances': 'Meubles et électroménager', 'Gambling': 'Jeux d’argent',
  'Home Improvement Retail': 'Magasins de bricolage', 'Internet Retail': 'Commerce en ligne', 'Leisure': 'Loisirs', 'Lodging': 'Hôtels', 'Luxury Goods': 'Luxe',
  'Packaging & Containers': 'Emballages', 'Personal Services': 'Services aux particuliers', 'Recreational Vehicles': 'Bateaux et camping-cars',
  'Residential Construction': 'Construction de logements', 'Resorts & Casinos': 'Casinos et complexes hôteliers', 'Restaurants': 'Restaurants', 'Specialty Retail': 'Magasins spécialisés',
  'Textile Manufacturing': 'Textile', 'Travel Services': 'Voyages', 'Beverages - Brewers': 'Bières', 'Beverages - Non-Alcoholic': 'Boissons sans alcool',
  'Beverages - Wineries & Distilleries': 'Vins et spiritueux', 'Confectioners': 'Confiserie', 'Discount Stores': 'Hypermarchés et discount', 'Education & Training Services': 'Enseignement',
  'Farm Products': 'Produits agricoles', 'Food Distribution': 'Distribution alimentaire', 'Grocery Stores': 'Supermarchés', 'Household & Personal Products': 'Hygiène et beauté',
  'Packaged Foods': 'Alimentation', 'Tobacco': 'Tabac', 'Oil & Gas Drilling': 'Forage pétrolier', 'Oil & Gas E&P': 'Extraction de pétrole et gaz',
  'Oil & Gas Equipment & Services': 'Services pétroliers', 'Oil & Gas Integrated': 'Pétrole et gaz', 'Oil & Gas Midstream': 'Transport de pétrole et gaz',
  'Oil & Gas Refining & Marketing': 'Raffinage', 'Thermal Coal': 'Charbon', 'Uranium': 'Uranium', 'Asset Management': 'Gestion d’actifs', 'Banks - Diversified': 'Banques',
  'Banks - Regional': 'Banques', 'Capital Markets': 'Banques d’affaires et courtiers', 'Credit Services': 'Crédit et paiements', 'Financial Conglomerates': 'Groupes financiers',
  'Financial Data & Stock Exchanges': 'Bourses et données financières', 'Insurance Brokers': 'Courtiers en assurance', 'Insurance - Diversified': 'Assurance',
  'Insurance - Life': 'Assurance vie', 'Insurance - Property & Casualty': 'Assurance dommages', 'Insurance - Reinsurance': 'Réassurance', 'Insurance - Specialty': 'Assurance spécialisée',
  'Mortgage Finance': 'Crédit immobilier', 'Shell Companies': 'Sociétés sans activité', 'Biotechnology': 'Biotechnologies', 'Diagnostics & Research': 'Diagnostic et recherche',
  'Drug Manufacturers - General': 'Médicaments', 'Drug Manufacturers - Specialty & Generic': 'Médicaments spécialisés et génériques', 'Health Information Services': 'Informatique de santé',
  'Healthcare Plans': 'Assurance santé', 'Medical Care Facilities': 'Cliniques et soins', 'Medical Devices': 'Appareils médicaux', 'Medical Instruments & Supplies': 'Matériel médical',
  'Medical Distribution': 'Distribution de médicaments', 'Pharmaceutical Retailers': 'Pharmacies', 'Aerospace & Defense': 'Aéronautique et défense', 'Airlines': 'Compagnies aériennes',
  'Airports & Air Services': 'Aéroports', 'Building Products & Equipment': 'Matériaux de construction', 'Business Equipment & Supplies': 'Fournitures de bureau',
  'Conglomerates': 'Groupes diversifiés', 'Consulting Services': 'Conseil', 'Electrical Equipment & Parts': 'Équipement électrique',
  'Engineering & Construction': 'Construction et ingénierie', 'Farm & Heavy Construction Machinery': 'Engins agricoles et de chantier',
  'Industrial Distribution': 'Distribution industrielle', 'Infrastructure Operations': 'Infrastructures', 'Integrated Freight & Logistics': 'Fret et logistique',
  'Marine Shipping': 'Transport maritime', 'Metal Fabrication': 'Travail des métaux', 'Pollution & Treatment Controls': 'Dépollution', 'Railroads': 'Trains',
  'Rental & Leasing Services': 'Location', 'Security & Protection Services': 'Sécurité', 'Specialty Business Services': 'Services aux entreprises',
  'Specialty Industrial Machinery': 'Machines et équipements', 'Staffing & Employment Services': 'Intérim et recrutement', 'Tools & Accessories': 'Outillage',
  'Trucking': 'Transport routier', 'Waste Management': 'Eau et déchets', 'Real Estate - Development': 'Promotion immobilière', 'Real Estate Services': 'Services immobiliers',
  'Real Estate - Diversified': 'Immobilier diversifié', 'REIT - Healthcare Facilities': 'Foncières de santé', 'REIT - Hotel & Motel': 'Foncières d’hôtels',
  'REIT - Industrial': 'Foncières d’entrepôts', 'REIT - Office': 'Foncières de bureaux', 'REIT - Residential': 'Foncières de logements', 'REIT - Retail': 'Foncières de commerces',
  'REIT - Mortgage': 'Prêts immobiliers', 'REIT - Specialty': 'Foncières spécialisées', 'REIT - Diversified': 'Foncières diversifiées', 'Communication Equipment': 'Équipement télécom',
  'Computer Hardware': 'Ordinateurs et serveurs', 'Consumer Electronics': 'Électronique grand public', 'Electronic Components': 'Composants électroniques',
  'Electronics & Computer Distribution': 'Distribution informatique', 'Information Technology Services': 'Services informatiques',
  'Scientific & Technical Instruments': 'Instruments de mesure', 'Semiconductor Equipment & Materials': 'Machines pour semi-conducteurs', 'Semiconductors': 'Semi-conducteurs',
  'Software - Application': 'Logiciels', 'Software - Infrastructure': 'Logiciels d’infrastructure', 'Solar': 'Solaire', 'Utilities - Diversified': 'Énergie et services',
  'Utilities - Independent Power Producers': 'Producteurs d’électricité', 'Utilities - Regulated Electric': 'Électricité', 'Utilities - Regulated Gas': 'Gaz',
  'Utilities - Regulated Water': 'Eau', 'Utilities - Renewable': 'Énergies renouvelables',
};
/** Yahoo writes « Banks - Regional » or « Banks—Regional » depending on the page. */
export const industryFr = (name?: string | null) => INDUSTRIES[(name ?? '').replace(/\s*—\s*/g, ' - ')] ?? 'Autre activité';

/** One sub-sector of a sector: its value, and the shares behind it. */
export interface SubSector { label: string; value: number; names: string[] }

/** Each sector that holds shares: its sub-sectors, the biggest first. What the funds add is left out: they only publish their big sectors. */
export function subSectorsOf(positions: ComputedPosition[], holdings: Holding[], industries: Record<string, string>): Map<string, SubSector[]> {
  const out = new Map<string, Map<string, SubSector>>();
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    if (isFund(h)) continue;
    const label = industryFr(industries[p.ticker]), name = h?.name ?? p.name;
    for (const [sector, pct] of Object.entries(exposureOf(h).sectors)) {
      const m = out.get(sector) ?? new Map<string, SubSector>(), x = m.get(label) ?? { label, value: 0, names: [] };
      x.value += (p.value * pct) / 100;
      if (!x.names.includes(name)) x.names.push(name);
      m.set(label, x); out.set(sector, m);
    }
  }
  return new Map([...out].filter(([k]) => k !== UNKNOWN).map(([k, m]) => [k, [...m.values()].filter((x) => x.value > 0.005).sort((a, b) => b.value - a.value)]));
}
