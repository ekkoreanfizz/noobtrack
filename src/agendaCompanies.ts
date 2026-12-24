/** The big companies followed in « Agenda », by sector of the app. Tickers checked on Yahoo Finance in December 2026. */
const BY_SECTOR: Record<string, [ticker: string, name: string][]> = {
  'Technologie': [['NVDA', 'Nvidia'], ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['AVGO', 'Broadcom'], ['TSM', 'TSMC'], ['ASML.AS', 'ASML'], ['SAP.DE', 'SAP']],
  'Santé': [['LLY', 'Eli Lilly'], ['JNJ', 'Johnson & Johnson'], ['NVO', 'Novo Nordisk'], ['NOVN.SW', 'Novartis'], ['ROG.SW', 'Roche'], ['SAN.PA', 'Sanofi'], ['AZN.L', 'AstraZeneca']],
  'Finance': [['JPM', 'JPMorgan'], ['BAC', 'Bank of America'], ['GS', 'Goldman Sachs'], ['V', 'Visa'], ['BNP.PA', 'BNP Paribas'], ['CS.PA', 'AXA'], ['HSBA.L', 'HSBC']],
  'Industrie': [['CAT', 'Caterpillar'], ['GE', 'GE Aerospace'], ['SIE.DE', 'Siemens'], ['SU.PA', 'Schneider Electric'], ['AIR.PA', 'Airbus'], ['SAF.PA', 'Safran'], ['RHM.DE', 'Rheinmetall']],
  'Conso. cyclique': [['AMZN', 'Amazon'], ['TSLA', 'Tesla'], ['MC.PA', 'LVMH'], ['RMS.PA', 'Hermès'], ['ITX.MC', 'Inditex (Zara)'], ['HD', 'Home Depot']],
  'Conso. de base': [['WMT', 'Walmart'], ['KO', 'Coca-Cola'], ['PG', 'Procter & Gamble'], ['COST', 'Costco'], ['NESN.SW', 'Nestlé'], ['OR.PA', 'L’Oréal']],
  'Énergie': [['XOM', 'ExxonMobil'], ['CVX', 'Chevron'], ['SHEL.L', 'Shell'], ['TTE.PA', 'TotalEnergies']],
  'Matériaux': [['LIN', 'Linde'], ['AI.PA', 'Air Liquide'], ['RIO.L', 'Rio Tinto'], ['BAS.DE', 'BASF']],
  'Communication': [['GOOGL', 'Alphabet (Google)'], ['META', 'Meta (Facebook)'], ['NFLX', 'Netflix'], ['DTE.DE', 'Deutsche Telekom'], ['ORA.PA', 'Orange']],
  'Services publics': [['NEE', 'NextEra'], ['IBE.MC', 'Iberdrola'], ['ENGI.PA', 'Engie'], ['ENEL.MI', 'Enel'], ['VIE.PA', 'Veolia']],
  'Immobilier': [['PLD', 'Prologis'], ['AMT', 'American Tower'], ['VNA.DE', 'Vonovia'], ['URW.PA', 'Unibail-Rodamco-Westfield']],
};
export interface Followed { ticker: string; name: string; sector: string | null; tie: 'mine' | 'watch' | null }
export const BIG: Followed[] = Object.entries(BY_SECTOR).flatMap(([sector, list]) => list.map(([ticker, name]) => ({ ticker, name, sector, tie: null })));
