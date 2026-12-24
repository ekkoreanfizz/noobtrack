import type { Candle } from '@/priceStats';
import type { Zone } from '@/sectorRotation';

/**
 * What is inside each big sector (« Secteurs »): a fund when one follows the theme alone, otherwise a basket of its
 * big listed companies, each counted the same. Companies checked by their industry on Yahoo Finance (December 2026).
 * `label`: names shown for a basket. Prices in other currencies are read in euros (Europe).
 */
export interface SubSector { name: string; named: string; plural?: boolean; tickers: string[]; label: string }
const s = (name: string, named: string, tickers: string, label: string, plural = false): SubSector => ({ name, named, plural, tickers: tickers.split(' '), label });
const p = (name: string, named: string, tickers: string, label: string) => s(name, named, tickers, label, true);

export const SUBS: Record<Zone, Record<string, SubSector[]>> = {
  europe: {
    'Technologie': [p('Semi-conducteurs', 'les semi-conducteurs', 'ASML.AS ASM.AS IFX.DE STMPA.PA BESI.AS', 'ASML, ASM International, Infineon, STMicroelectronics, BESI'), p('Logiciels', 'les logiciels', 'SAP.DE DSY.PA SGE.L NEM.DE TEMN.SW', 'SAP, Dassault Systèmes, Sage, Nemetschek, Temenos'), p('Services informatiques', 'les services informatiques', 'CAP.PA BC8.DE REY.MI SOP.PA', 'Capgemini, Bechtle, Reply, Sopra Steria')],
    'Santé': [p('Médicaments', 'les médicaments', 'NOVO-B.CO NOVN.SW AZN.L SAN.PA GSK.L', 'Novo Nordisk, Novartis, AstraZeneca, Sanofi, GSK'), s('Matériel médical', 'le matériel médical', 'PHIA.AS SHL.DE EL.PA COLO-B.CO SN.L ALC.SW', 'Philips, Siemens Healthineers, EssilorLuxottica, Coloplast, Smith & Nephew, Alcon'), p('Laboratoires et analyses', 'les laboratoires', 'LONN.SW ERF.PA BIM.PA DIM.PA', 'Lonza, Eurofins, bioMérieux, Sartorius Stedim')],
    'Finance': [p('Banques', 'les banques', 'EXV1.DE', 'fonds STOXX Europe 600 Banques'), p('Assurances', 'les assurances', 'EXH5.DE', 'fonds STOXX Europe 600 Assurance'), s('Gestion et Bourses', 'la gestion d’actifs', 'EXH2.DE', 'fonds STOXX Europe 600 Services financiers')],
    'Industrie': [s('Défense', 'la défense', 'EUDF.DE', 'fonds WisdomTree Europe Defence, depuis mars 2025'), s('Aéronautique', 'l’aéronautique', 'AIR.PA SAF.PA RR.L MTX.DE', 'Airbus, Safran, Rolls-Royce, MTU'), s('Équipement électrique', 'l’équipement électrique', 'SU.PA SIE.DE ABBN.SW LR.PA PRY.MI', 'Schneider, Siemens, ABB, Legrand, Prysmian'), p('Machines', 'les machines', 'ATCO-A.ST SAND.ST VOLV-B.ST KNEBV.HE G1A.DE', 'Atlas Copco, Sandvik, Volvo, Kone, GEA'), s('Transport', 'le transport', 'DSV.CO DHL.DE MAERSK-B.CO KNIN.SW', 'DSV, DHL, Maersk, Kuehne + Nagel'), s('Construction', 'la construction', 'EXV8.DE', 'fonds STOXX Europe 600 Construction et matériaux')],
    'Conso. cyclique': [s('Automobile', 'l’automobile', 'EXV5.DE', 'fonds STOXX Europe 600 Automobile'), s('Luxe', 'le luxe', 'MC.PA RMS.PA CFR.SW KER.PA MONC.MI', 'LVMH, Hermès, Richemont, Kering, Moncler'), p('Magasins', 'les magasins', 'EXH8.DE', 'fonds STOXX Europe 600 Distribution'), p('Voyages et loisirs', 'les voyages', 'EXV9.DE', 'fonds STOXX Europe 600 Voyages et loisirs')],
    'Conso. de base': [s('Alimentation et boissons', 'l’alimentation', 'EXH3.DE', 'fonds STOXX Europe 600 Alimentation et boissons'), s('Beauté et hygiène', 'la beauté', 'OR.PA ULVR.L HEN3.DE BEI.DE RKT.L', 'L’Oréal, Unilever, Henkel, Beiersdorf, Reckitt'), p('Supermarchés', 'les supermarchés', 'AD.AS TSCO.L CA.PA SBRY.L', 'Ahold Delhaize, Tesco, Carrefour, Sainsbury’s')],
    'Énergie': [p('Pétrole et gaz', 'les pétroliers', 'SHEL.L TTE.PA BP.L ENI.MI EQNR.OL REP.MC', 'Shell, TotalEnergies, BP, Eni, Equinor, Repsol'), p('Services pétroliers', 'les services pétroliers', 'SBMO.AS SPM.MI TE.PA SUBC.OL', 'SBM Offshore, Saipem, Technip Energies, Subsea 7')],
    'Matériaux': [s('Chimie', 'la chimie', 'EXV7.DE', 'fonds STOXX Europe 600 Chimie'), p('Mines et acier', 'les mines', 'EXV6.DE', 'fonds STOXX Europe 600 Matières premières'), s('Ciment', 'le ciment', 'HEI.DE BZU.MI VCT.PA', 'Heidelberg Materials, Buzzi, Vicat')],
    'Communication': [p('Télécoms', 'les télécoms', 'EXV2.DE', 'fonds STOXX Europe 600 Télécoms'), p('Médias', 'les médias', 'EXH6.DE', 'fonds STOXX Europe 600 Médias')],
    'Services publics': [s('Électricité', 'l’électricité', 'IBE.MC ENEL.MI RWE.DE EOAN.DE SSE.L', 'Iberdrola, Enel, RWE, E.ON, SSE'), s('Eau et déchets', 'l’eau', 'VIE.PA SVT.L UU.L PNN.L', 'Veolia, Severn Trent, United Utilities, Pennon')],
    'Immobilier': [p('Logements', 'les logements', 'VNA.DE LEG.DE TEG.DE', 'Vonovia, LEG, TAG'), p('Centres commerciaux', 'les centres commerciaux', 'URW.PA LI.PA CARM.PA MERY.PA', 'Unibail-Rodamco-Westfield, Klépierre, Carmila, Mercialys'), p('Bureaux et entrepôts', 'les bureaux et entrepôts', 'SGRO.L GFC.PA COV.PA', 'Segro, Gecina, Covivio')],
  },
  us: {
    'Technologie': [p('Semi-conducteurs', 'les semi-conducteurs', 'SOXX', 'fonds iShares Semiconductor'), p('Logiciels', 'les logiciels', 'IGV', 'fonds iShares Tech-Software'), s('Cybersécurité', 'la cybersécurité', 'CIBR', 'fonds First Trust Cybersecurity')],
    'Santé': [p('Médicaments', 'les médicaments', 'IHE', 'fonds iShares U.S. Pharmaceuticals'), p('Biotechs', 'les biotechs', 'XBI', 'fonds SPDR S&P Biotech'), s('Matériel médical', 'le matériel médical', 'IHI', 'fonds iShares U.S. Medical Devices'), p('Cliniques et assureurs santé', 'les cliniques et assureurs santé', 'IHF', 'fonds iShares U.S. Healthcare Providers')],
    'Finance': [p('Grandes banques', 'les grandes banques', 'KBWB', 'fonds Invesco KBW Bank'), p('Banques régionales', 'les banques régionales', 'KRE', 'fonds SPDR S&P Regional Banking'), p('Assurances', 'les assurances', 'KIE', 'fonds SPDR S&P Insurance'), p('Courtiers et Bourses', 'les courtiers', 'IAI', 'fonds iShares U.S. Broker-Dealers')],
    'Industrie': [s('Défense et aéronautique', 'la défense', 'ITA', 'fonds iShares U.S. Aerospace & Defense'), s('Équipement électrique', 'l’équipement électrique', 'ETN EMR AME HUBB ROK', 'Eaton, Emerson, Ametek, Hubbell, Rockwell'), p('Machines', 'les machines', 'CAT DE CMI PCAR PH', 'Caterpillar, Deere, Cummins, Paccar, Parker-Hannifin'), s('Transport', 'le transport', 'IYT', 'fonds iShares U.S. Transportation')],
    'Conso. cyclique': [s('Automobile', 'l’automobile', 'TSLA GM F', 'Tesla, General Motors, Ford'), p('Magasins', 'les magasins', 'XRT', 'fonds SPDR S&P Retail'), s('Construction de maisons', 'la construction de maisons', 'ITB', 'fonds iShares U.S. Home Construction'), p('Hôtels et voyages', 'les hôtels et voyages', 'BKNG MAR HLT RCL', 'Booking, Marriott, Hilton, Royal Caribbean'), p('Restaurants', 'les restaurants', 'MCD SBUX CMG YUM', 'McDonald’s, Starbucks, Chipotle, Yum')],
    'Conso. de base': [s('Alimentation et boissons', 'l’alimentation', 'KO PEP MDLZ GIS HSY', 'Coca-Cola, PepsiCo, Mondelez, General Mills, Hershey'), s('Beauté et hygiène', 'la beauté', 'PG CL KMB CHD EL', 'Procter & Gamble, Colgate, Kimberly-Clark, Church & Dwight, Estée Lauder'), p('Grandes surfaces', 'les grandes surfaces', 'WMT COST KR TGT', 'Walmart, Costco, Kroger, Target')],
    'Énergie': [p('Géants du pétrole', 'les géants du pétrole', 'XOM CVX', 'ExxonMobil, Chevron'), p('Producteurs', 'les producteurs de pétrole', 'XOP', 'fonds SPDR S&P Oil & Gas Exploration'), p('Services pétroliers', 'les services pétroliers', 'OIH', 'fonds VanEck Oil Services')],
    'Matériaux': [s('Chimie', 'la chimie', 'LIN SHW APD ECL PPG', 'Linde, Sherwin-Williams, Air Products, Ecolab, PPG'), p('Mines d’or', 'les mines d’or', 'GDX', 'fonds VanEck Gold Miners, monde entier'), p('Mines de cuivre', 'les mines de cuivre', 'COPX', 'fonds Global X Copper Miners, monde entier')],
    'Communication': [s('Internet', 'l’internet', 'GOOGL META PINS', 'Alphabet, Meta, Pinterest'), p('Médias et streaming', 'les médias', 'NFLX DIS FOXA', 'Netflix, Disney, Fox'), p('Télécoms', 'les télécoms', 'IYZ', 'fonds iShares U.S. Telecommunications')],
    'Services publics': [s('Électricité', 'l’électricité', 'NEE SO DUK AEP', 'NextEra, Southern, Duke, American Electric Power'), s('Nucléaire', 'le nucléaire', 'CEG VST', 'Constellation, Vistra'), s('Eau', 'l’eau', 'AWK WTRG', 'American Water Works, Essential Utilities')],
    'Immobilier': [p('Logements', 'les logements', 'ESS MAA', 'Essex, Mid-America Apartment'), p('Commerces', 'les commerces', 'SPG O KIM REG', 'Simon Property, Realty Income, Kimco, Regency'), p('Centres de données', 'les centres de données', 'EQIX DLR', 'Equinix, Digital Realty')],
  },
};

/** Listing places that do not quote in euros → the Yahoo rate « 1 euro = … ». */
const RATE: Record<string, string> = { L: 'EURGBP=X', SW: 'EURCHF=X', ST: 'EURSEK=X', CO: 'EURDKK=X', OL: 'EURNOK=X' };
const rateOf = (t: string) => RATE[t.split('.')[1] ?? ''];
export const subTickers = (zone: Zone): string[] => {
  const all = Object.values(SUBS[zone]).flat().flatMap((x) => x.tickers);
  return [...new Set([...all, ...all.map(rateOf).filter(Boolean)])];
};

/** One series for a sub-sector: the fund's, or the basket's index (mean of the companies' daily changes, in euros). */
export function subSeries(sub: SubSector, candles: Record<string, Candle[] | undefined>): Candle[] {
  const lines = sub.tickers.map((t) => {
    const pts = candles[t] ?? [], rate = rateOf(t);
    if (!rate) return pts;
    const fx = candles[rate] ?? [];
    if (!fx.length) return [];
    let i = 0;
    return pts.flatMap((c) => { while (i + 1 < fx.length && fx[i + 1].date <= c.date) i++; return fx[i].date <= c.date ? [{ ...c, close: c.close / fx[i].close }] : []; });
  });
  // A company whose prices are missing would change the basket: no figure rather than another one.
  if (lines.some((l) => l.length < 2)) return [];
  if (lines.length === 1) return lines[0];
  const start = lines.map((l) => l[0].date).sort().at(-1)!;
  const maps = lines.map((l) => new Map(l.map((c) => [c.date, c.close])));
  const last = lines.map((l) => [...l].reverse().find((c) => c.date <= start)!.close);
  const out: Candle[] = [];
  let index = 100;
  for (const date of [...new Set(lines.flatMap((l) => l.map((c) => c.date)))].sort()) {
    if (date < start) continue;
    let sum = 0;
    maps.forEach((m, k) => { const c = m.get(date); if (c) { sum += c / last[k] - 1; last[k] = c; } });
    index *= 1 + sum / maps.length;
    out.push({ date, close: index, high: index, low: index, volume: null });
  }
  return out;
}
