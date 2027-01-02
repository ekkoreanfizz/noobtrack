import type { Exposure } from '@/exposure';

/**
 * SCPI sold in France. Yahoo has no price for any of them (checked on 2 January 2027), so they are found here by name and their
 * unit value is typed by hand. Names and management companies: lists of centraledesscpi.com and toutsurmesfinances.com, read on
 * 2 January 2027. ISIN: only those printed in Suravenir's official list of supports (Linxea Avenir 2, 1 January 2026); a code is
 * never guessed. One that is missing is added by hand from the search field.
 */
const LIST = `
Accès Valeur Pierre|BNP Paribas REIM
Accimmo Pierre|BNP Paribas REIM
ActivImmo|Alderan
AEW Commerces Europe|AEW
AEW Opportunités Europe|AEW
AEW Paris Commerces|AEW
AEW Patrimoine Santé|AEW
Aestiam Agora|Aestiam
Aestiam Horizon|Aestiam
Affinités Pierre|Groupama Gan REIM
Allianz Diverscity|Allianz Immovalor
Allianz Pierre|Allianz Immovalor
Alta Convictions|Altarea IM
Altixia Cadence XII|Altixia REIM
Altixia Commerces|Altixia REIM
Atlantique Mur Régions|Otoktone 3i
Atout Pierre Diversification|AEW|QS0002005625
Atream Hôtels|Atream
Attraits Pierre|Groupama Gan REIM
Buroboutic Métropoles|Fiducial Gérance
Cap Foncières & Territoires|Foncières et Territoires
Capiforce|Fiducial Gérance
Carac Perspectives Immo|Atream
Cœur d’Avenir|Sogenial Immobilier
Cœur d’Europe|Sogenial Immobilier
Cœur de Régions|Sogenial Immobilier
Cœur de Ville|Sogenial Immobilier
Comète|Alderan
Corum Eurion|Corum AM
Corum Origin|Corum AM
Corum USA|Corum AM
Corum XL|Corum AM
Crédit Mutuel Pierre 1|La Française REM
Cristal Life|Inter Gestion
Cristal Rente|Inter Gestion
Darwin RE01|Darwin Invest
Eden|Advenis REIM
Edissimmo|Amundi Immobilier
Edmond de Rothschild Europa|Edmond de Rothschild REIM
Efimmo 1|Sofidy|QS0002006003
Elevation Tertiom|Elevation Capital Partners
Elialys|Advenis REIM
Elysées Pierre|HSBC REIM
Épargne Foncière|La Française REM
Épargne Pierre|Atland Voisin
Épargne Pierre Europe|Atland Voisin
Épargne Pierre Sophia|Atland Voisin
Epsicap Nano|Epsicap REIM
ESG Pierre Capitale|Swiss Life AM
Eurovalys|Advenis REIM
Ficommerce Proximité|Fiducial Gérance
Foncière des Praticiens|Magellim REIM
France Investipierre|BNP Paribas REIM
Fructipierre|AEW
Génépierre|Amundi Immobilier
GMA Essentialis|Greenman Arth
Imarea Pierre|BNP Paribas REIM
Immo Évolutif|AEW
Immo Placement|Atland Voisin
Immorente|Sofidy|QS0002006011
Iroko Atlas|Iroko
Iroko Zen|Iroko
Kyaneos Pierre|Kyaneos AM
Laffitte Pierre|AEW|QS0002005338
Le Patrimoine Foncier|Aestiam
LF Avenir Santé|La Française REM
LF Croissance & Territoires|La Française REM
LF Europimmo|La Française REM
LF Grand Paris Patrimoine|La Française REM
LF Les Grands Palais|La Française REM
LF Opportunité Immo|La Française REM
Linaclub|Aestiam
Log In|Theoreim
Logipierre 3|Fiducial Gérance
L’Oustal des Aveyronnais|Amundi Immobilier
Métronome|Midi 2i
Mistral Sélection|Swiss Life AM
MomenTime|Arkéa REIM|FR001400TMJ5
MyShareSCPI|MyShareCompany
NCap Continent|Norma Capital
NCap Éducation Santé|Norma Capital
NCap Régions|Norma Capital
Notapierre|Unofi
Novapierre 1|Paref Gestion
Novapierre Résidentiel|Paref Gestion
Novaxia Neo|Novaxia Investissement
Optimale|Consultim AM
Opus Real|BNP Paribas REIM
Osmo Énergie|Mata Capital IM
Paref Evo|Paref Gestion
Paref Hexa|Paref Gestion
Paref Prima|Paref Gestion
Patrimmo Commerce|Praemia REIM|QS0002005299
Patrimmo Croissance Impact|Praemia REIM|QS0002005708
Perial Grand Paris (PF Grand Paris)|Perial AM
Perial Hospitalité Europe (PF Hospitalité Europe)|Perial AM
Perial O2 (PFO2)|Perial AM|QS0002006359
Perial Opportunités Europe (PFO)|Perial AM
Perial Opportunités Territoires|Perial AM
Pierre Expansion Santé|Fiducial Gérance
Pierre Sélection|BNP Paribas REIM
Pierrevenus|Aestiam
Pierval Santé|Euryale
Primofamily|Praemia REIM|QS0002006342
Primopierre|Praemia REIM|QS0002005285
Primovie|Praemia REIM|QS0002005324
Reason|MNK Partners
Remake Live|Remake AM|QS0002005629
Rivoli Avenir Patrimoine|Amundi Immobilier|QS0002005346
Selectinvest 1|La Française REM
Sélectipierre 2|Fiducial Gérance
Sofiboutique|Sofidy
Sofidy Europe Invest|Sofidy
Sofidynamic|Sofidy
Sofipierre|Sofidy
Soprorente|Fiducial Gérance
Tourisme & Littoral|Atream
Transitions Europe|Arkéa REIM|FR001400EGA8
Ufifrance Immobilier|Praemia REIM
Unidelta|Deltager
Upeka|Axipit REP
Urban Cœur Commerce|Urban Premium
Wemo One|Wemo REIM
`;
export interface Scpi { name: string; manager: string; isin?: string }
export const SCPI_LIST: Scpi[] = LIST.trim().split('\n').map((l) => { const [name, manager, isin] = l.split('|'); return { name, manager, ...(isin ? { isin } : {}) }; });

const plain = (s: string) => s.replace(/œ/gi, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Words typed around the name: they say nothing about which SCPI it is. */
const AROUND = new Set(['scpi', 'linxea', 'part', 'parts', 'de', 'd', 'la', 'le', 'les', 'l', 'et', 'des']);
const words = (s: string) => plain(s).split(' ').filter((w) => w && !AROUND.has(w));

/** SCPI whose name, management company or ISIN matches what is typed (accents, spaces and the word « SCPI » don't matter); « scpi » alone gives them all. */
export function findScpi(q: string): Scpi[] {
  const wanted = words(q), all = plain(q).split(' ');
  if (!wanted.length) return all.includes('scpi') ? SCPI_LIST : [];
  const glued = wanted.join('');
  if (glued.length < 2) return [];
  const score = (s: Scpi) => {
    const name = words(s.name), joined = name.join('');
    if (s.isin?.toLowerCase() === glued || joined === glued) return 0;
    if (joined.startsWith(glued)) return 1;
    // « transition europe » is « Transitions Europe » ; « activ immo » is « ActivImmo ».
    if (wanted.every((w) => name.some((n) => n.startsWith(w)))) return 2;
    if (glued.length >= 4 && joined.includes(glued)) return 3;
    return wanted.every((w) => w.length > 2 && words(s.manager).some((n) => n.startsWith(w))) ? 4 : 9;
  };
  return SCPI_LIST.map((s) => ({ s, k: score(s) })).filter((x) => x.k < 9).sort((a, b) => a.k - b.k).map((x) => x.s);
}

/** Code of a line without a stock-exchange ticker: its ISIN, else one made from its name. */
export const scpiTicker = (s: { name: string; isin?: string }) => s.isin ?? `SCPI-${plain(s.name).toUpperCase().replace(/ /g, '-').slice(0, 28)}`;
/** Real estate for all of it; the countries stay to be filled in. */
export const SCPI_EXPOSURE: Exposure = { sectors: { Immobilier: 100 }, countries: {}, source: 'immobilier, pays à préciser' };
