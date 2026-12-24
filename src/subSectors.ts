import type { Candle } from '@/priceStats';
import type { Zone } from '@/sectorRotation';

/**
 * What is inside each big sector (« Secteurs »): a fund when one follows the theme alone, otherwise a basket of its
 * big listed companies, each counted the same. Companies checked by their industry on Yahoo Finance (December 2026).
 * `label`: names shown for a basket. Prices in other currencies are read in euros (Europe).
 */
export interface SubSector { name: string; tickers: string[]; label: string }
const s = (name: string, tickers: string, label: string): SubSector => ({ name, tickers: tickers.split(' '), label });

export const SUBS: Record<Zone, Record<string, SubSector[]>> = {
  europe: {
    'Technologie': [s('Semi-conducteurs', 'ASML.AS ASM.AS IFX.DE STMPA.PA BESI.AS', 'ASML, ASM International, Infineon, STMicroelectronics, BESI'), s('Logiciels', 'SAP.DE DSY.PA SGE.L NEM.DE TEMN.SW', 'SAP, Dassault Systèmes, Sage, Nemetschek, Temenos'), s('Services informatiques', 'CAP.PA BC8.DE REY.MI SOP.PA', 'Capgemini, Bechtle, Reply, Sopra Steria')],
    'Santé': [s('Médicaments', 'NOVO-B.CO NOVN.SW AZN.L SAN.PA GSK.L', 'Novo Nordisk, Novartis, AstraZeneca, Sanofi, GSK'), s('Matériel médical', 'PHIA.AS SHL.DE EL.PA COLO-B.CO SN.L ALC.SW', 'Philips, Siemens Healthineers, EssilorLuxottica, Coloplast, Smith & Nephew, Alcon'), s('Laboratoires et analyses', 'LONN.SW ERF.PA BIM.PA DIM.PA', 'Lonza, Eurofins, bioMérieux, Sartorius Stedim')],
    'Finance': [s('Banques', 'EXV1.DE', 'fonds STOXX Europe 600 Banques'), s('Assurances', 'EXH5.DE', 'fonds STOXX Europe 600 Assurance'), s('Gestion et Bourses', 'EXH2.DE', 'fonds STOXX Europe 600 Services financiers')],
    'Industrie': [s('Défense', 'EUDF.DE', 'fonds WisdomTree Europe Defence, depuis mars 2025'), s('Aéronautique', 'AIR.PA SAF.PA RR.L MTX.DE', 'Airbus, Safran, Rolls-Royce, MTU'), s('Équipement électrique', 'SU.PA SIE.DE ABBN.SW LR.PA PRY.MI', 'Schneider, Siemens, ABB, Legrand, Prysmian'), s('Machines', 'ATCO-A.ST SAND.ST VOLV-B.ST KNEBV.HE G1A.DE', 'Atlas Copco, Sandvik, Volvo, Kone, GEA'), s('Transport', 'DSV.CO DHL.DE MAERSK-B.CO KNIN.SW', 'DSV, DHL, Maersk, Kuehne + Nagel'), s('Construction', 'EXV8.DE', 'fonds STOXX Europe 600 Construction et matériaux')],
    'Conso. cyclique': [s('Automobile', 'EXV5.DE', 'fonds STOXX Europe 600 Automobile'), s('Luxe', 'MC.PA RMS.PA CFR.SW KER.PA MONC.MI', 'LVMH, Hermès, Richemont, Kering, Moncler'), s('Magasins', 'EXH8.DE', 'fonds STOXX Europe 600 Distribution'), s('Voyages et loisirs', 'EXV9.DE', 'fonds STOXX Europe 600 Voyages et loisirs')],
    'Conso. de base': [s('Alimentation et boissons', 'EXH3.DE', 'fonds STOXX Europe 600 Alimentation et boissons'), s('Beauté et hygiène', 'OR.PA ULVR.L HEN3.DE BEI.DE RKT.L', 'L’Oréal, Unilever, Henkel, Beiersdorf, Reckitt'), s('Supermarchés', 'AD.AS TSCO.L CA.PA SBRY.L', 'Ahold Delhaize, Tesco, Carrefour, Sainsbury’s')],
    'Énergie': [s('Pétrole et gaz', 'SHEL.L TTE.PA BP.L ENI.MI EQNR.OL REP.MC', 'Shell, TotalEnergies, BP, Eni, Equinor, Repsol'), s('Services pétroliers', 'SBMO.AS SPM.MI TE.PA SUBC.OL', 'SBM Offshore, Saipem, Technip Energies, Subsea 7')],
    'Matériaux': [s('Chimie', 'EXV7.DE', 'fonds STOXX Europe 600 Chimie'), s('Mines et acier', 'EXV6.DE', 'fonds STOXX Europe 600 Matières premières'), s('Ciment', 'HEI.DE BZU.MI VCT.PA', 'Heidelberg Materials, Buzzi, Vicat')],
    'Communication': [s('Télécoms', 'EXV2.DE', 'fonds STOXX Europe 600 Télécoms'), s('Médias', 'EXH6.DE', 'fonds STOXX Europe 600 Médias')],
    'Services publics': [s('Électricité', 'IBE.MC ENEL.MI RWE.DE EOAN.DE SSE.L', 'Iberdrola, Enel, RWE, E.ON, SSE'), s('Eau et déchets', 'VIE.PA SVT.L UU.L PNN.L', 'Veolia, Severn Trent, United Utilities, Pennon')],
    'Immobilier': [s('Logements', 'VNA.DE LEG.DE TEG.DE', 'Vonovia, LEG, TAG'), s('Centres commerciaux', 'URW.PA LI.PA CARM.PA MERY.PA', 'Unibail-Rodamco-Westfield, Klépierre, Carmila, Mercialys'), s('Bureaux et entrepôts', 'SGRO.L GFC.PA COV.PA', 'Segro, Gecina, Covivio')],
  },
  us: {
    'Technologie': [s('Semi-conducteurs', 'SOXX', 'fonds iShares Semiconductor'), s('Logiciels', 'IGV', 'fonds iShares Tech-Software'), s('Cybersécurité', 'CIBR', 'fonds First Trust Cybersecurity')],
    'Santé': [s('Médicaments', 'IHE', 'fonds iShares U.S. Pharmaceuticals'), s('Biotechs', 'XBI', 'fonds SPDR S&P Biotech'), s('Matériel médical', 'IHI', 'fonds iShares U.S. Medical Devices'), s('Cliniques et assureurs santé', 'IHF', 'fonds iShares U.S. Healthcare Providers')],
    'Finance': [s('Grandes banques', 'KBWB', 'fonds Invesco KBW Bank'), s('Banques régionales', 'KRE', 'fonds SPDR S&P Regional Banking'), s('Assurances', 'KIE', 'fonds SPDR S&P Insurance'), s('Courtiers et Bourses', 'IAI', 'fonds iShares U.S. Broker-Dealers')],
    'Industrie': [s('Défense et aéronautique', 'ITA', 'fonds iShares U.S. Aerospace & Defense'), s('Équipement électrique', 'ETN EMR AME HUBB ROK', 'Eaton, Emerson, Ametek, Hubbell, Rockwell'), s('Machines', 'CAT DE CMI PCAR PH', 'Caterpillar, Deere, Cummins, Paccar, Parker-Hannifin'), s('Transport', 'IYT', 'fonds iShares U.S. Transportation')],
    'Conso. cyclique': [s('Automobile', 'TSLA GM F', 'Tesla, General Motors, Ford'), s('Magasins', 'XRT', 'fonds SPDR S&P Retail'), s('Construction de maisons', 'ITB', 'fonds iShares U.S. Home Construction'), s('Hôtels et voyages', 'BKNG MAR HLT RCL', 'Booking, Marriott, Hilton, Royal Caribbean'), s('Restaurants', 'MCD SBUX CMG YUM', 'McDonald’s, Starbucks, Chipotle, Yum')],
    'Conso. de base': [s('Alimentation et boissons', 'KO PEP MDLZ GIS HSY', 'Coca-Cola, PepsiCo, Mondelez, General Mills, Hershey'), s('Beauté et hygiène', 'PG CL KMB CHD EL', 'Procter & Gamble, Colgate, Kimberly-Clark, Church & Dwight, Estée Lauder'), s('Grandes surfaces', 'WMT COST KR TGT', 'Walmart, Costco, Kroger, Target')],
    'Énergie': [s('Géants du pétrole', 'XOM CVX', 'ExxonMobil, Chevron'), s('Producteurs', 'XOP', 'fonds SPDR S&P Oil & Gas Exploration'), s('Services pétroliers', 'OIH', 'fonds VanEck Oil Services')],
    'Matériaux': [s('Chimie', 'LIN SHW APD ECL PPG', 'Linde, Sherwin-Williams, Air Products, Ecolab, PPG'), s('Mines d’or', 'GDX', 'fonds VanEck Gold Miners, monde entier'), s('Mines de cuivre', 'COPX', 'fonds Global X Copper Miners, monde entier')],
    'Communication': [s('Internet', 'GOOGL META PINS', 'Alphabet, Meta, Pinterest'), s('Médias et streaming', 'NFLX DIS FOXA', 'Netflix, Disney, Fox'), s('Télécoms', 'IYZ', 'fonds iShares U.S. Telecommunications')],
    'Services publics': [s('Électricité', 'NEE SO DUK AEP', 'NextEra, Southern, Duke, American Electric Power'), s('Nucléaire', 'CEG VST', 'Constellation, Vistra'), s('Eau', 'AWK WTRG', 'American Water Works, Essential Utilities')],
    'Immobilier': [s('Logements', 'ESS MAA', 'Essex, Mid-America Apartment'), s('Commerces', 'SPG O KIM REG', 'Simon Property, Realty Income, Kimco, Regency'), s('Centres de données', 'EQIX DLR', 'Equinix, Digital Realty')],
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
