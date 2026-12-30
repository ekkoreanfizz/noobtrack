/*
 * Zones read by eye on the monthly charts of Le Podcast de la Bourse: prices are therefore
 * approximate, and counted in the shares of `CHECKED`. Interparfums: his chart leaves out free shares of 2020 and 2021 (its
 * 2019 close is 21 % over the company's own, once adjusted) and the 1 for 20 of July 2026 came after. His zone, read 17-20.8,
 * is put back on the candles it rests on (2017 and March 2020); the one at 6.3-9.7 rests on nothing once they are right. Monthly drawings only, the most recent video of each title. `line`: the band under the lows
 * [month, price, a month's slope, contacts]; `up`: how far above it its parallel over the tops was drawn, and its contacts.
 */
/** [month, price, a month's slope, contacts] */
type Line = [string, number, number, string[]];
export interface VideoDrawing { date: string; video?: string; at?: number; zones: [number, number][]; line?: Line; up?: [number, string[]] }

const FULL: Record<string, VideoDrawing> = {
  'SU.PA': { date: '2026-12-18', video: 'cgTc-SoyquE', at: 2095, zones: [[205.5, 214.2], [159.4, 175.3], [106.4, 123.3]], line: ['2020-03-01', 60.3, 1.81, ['2020-03', '2022-09', '2023-10', '2025-04']], up: [85, ['2022-01', '2024-06']] },
  '^FCHI': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 3245, zones: [[7475, 7655], [6705, 6895]], line: ['2020-04-01', 4203, 44.5, ['2020-04', '2022-09', '2025-04']] },
  'AIR.PA': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 3665, zones: [[115, 122.5], [80, 87.5]], line: ['2020-03-01', 47, 1.325, ['2020-03', '2022-09', '2024-10', '2025-04']] },
  'DG.PA': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 4185, zones: [[96.5, 101.5]], line: ['2008-10-01', 21, 0.249, ['2008-10', '2011-11', '2012-06', '2013-03', '2014-10', '2020-03']], up: [49, ['2020-01', '2023-04', '2024-03']] },
  'NRO.PA': { date: '2026-11-06', video: 'ZsSb2fExAyg', at: 4632, zones: [[28.3, 29.8], [39.7, 40.3]], line: ['2009-03-01', 4.26, 0.101, ['2009-03', '2011-12', '2013-04', '2020-03']] },
  'EL.PA': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 5088, zones: [[81, 98]], line: ['2009-03-01', 30.3, 0.46, ['2009-03', '2020-03']] },
  'AI.PA': { date: '2026-11-20', video: 'HMxWcYQqg3Q', at: 3962, zones: [[134.8, 143.1]], line: ['2009-06-01', 27.6, 0.331, ['2009-03', '2016-02', '2020-03']] },
};
/** Zones alone, by date of the video. */
const ZONES: Record<string, Record<string, [number, number][]>> = {
  '2026-12-18': {
    'BIM.PA': [[64, 69]], 'ORA.PA': [[10, 12], [6.5, 7.5]], 'RUI.PA': [[18, 21]], 'GLE.PA': [[47, 52]], 'EN.PA': [[37.7, 39]], 'KER.PA': [[105, 141.5], [13, 44.5]],
    'ACA.PA': [[13.7, 15.3]], 'MC.PA': [[340, 390], [238, 265]], 'SAN.PA': [[62.5, 67.5], [39.5, 46]], 'SAF.PA': [[260, 267], [116, 135]], 'FGR.PA': [[40.7, 49.6]], 'TTE.PA': [[48.85, 55.4], [34.25, 39.2]],
    'AMUN.PA': [[74.7, 81.2], [58, 61.2], [41.2, 47]], 'BNP.PA': [[64, 67.4]], 'CA.PA': [[11.5, 13.5], [5.5, 7], [18.5, 20]], 'IPN.PA': [[119, 126], [76, 84]],
  },
  '2026-12-11': {
    'ASML.AS': [[1000, 1100]], 'NEX.PA': [[60, 69], [22, 30]], 'FDJU.PA': [[18.38, 19.5]], 'CAP.PA': [[148, 152], [57, 75]], 'DSY.PA': [[19, 22], [10, 12.8], [31, 33.5]], 'NVDA': [[139, 153], [75, 93]],
    'SGO.PA': [[37.4, 45.9], [13, 22.4]],
  },
  '2026-12-04': {
    'HO.PA': [[210, 215], [273, 278]], 'EDEN.PA': [[18.2, 19.8], [12.7, 15], [29.4, 30.8]], 'WAVE.PA': [[14.2, 17], [3.8, 6.9]], 'ERA.PA': [[9, 14]], 'ETL.PA': [[1.13, 1.38]],
    'ADS.DE': [[79, 95]], 'FRVIA.PA': [[5.3, 6.2]], 'SWP.PA': [[28.5, 30.3], [19.3, 21], [8.7, 11.5]], 'TTWO': [[174, 185], [85, 101]],
  },
  '2026-11-20': {
    'ADP.PA': [[83.5, 91], [58.5, 66.5]], 'AC.PA': [[33.7, 35.6]], 'DIM.PA': [[141, 152], [50, 80], [202, 216]], 'PRX.AS': [[31.7, 35], [18.3, 21.6]], 'ODET.PA': [[985, 1090], [480, 580]],
    'GTT.PA': [[113.5, 120.5]], 'NXI.PA': [[5.2, 6.6]], 'DIS': [[78.5, 82], [27, 37], [122.5, 126]], 'MRVL': [[92, 112]],
  },
  '2026-11-13': {
    'AMAT': [[227, 256], [133, 170]], 'C': [[82, 86]], 'CTSH': [[37.4, 42.1], [22, 27.8]], 'GE': [[171, 190], [111, 130]], 'GILD': [[86, 91]], 'HUM': [[162, 210], [55, 92]],
    'KLAC': [[65, 88]], 'LMT': [[485, 505], [387, 417]], 'NFLX': [[61, 69], [39, 44]], 'ON': [[42, 52], [20, 28]], 'ORCL': [[106, 126], [52, 68]], 'BKNG': [[88, 100], [51, 64]],
    'TXN': [[190, 207], [128, 146]], 'CRM': [[107, 121]], 'EXPE': [[180, 201], [98, 124]], 'AMP': [[555, 575]],
  },
  '2026-11-06': {
    'WKL.AS': [[50, 56]], 'RMS.PA': [[900, 1055], [505, 675]], 'CS.PA': [[41.8, 44], [26.2, 31.1]], 'RNO.PA': [[20, 22.5], [11, 14], [49, 56]], 'ABN.AS': [[25, 27.7]],
    'ELIOR.PA': [[1.56, 1.87]], 'RHM.DE': [[440, 562]], 'SOI.PA': [[21.5, 29]], 'ENGI.PA': [[16, 16.9], [28.9, 30.1]], 'RACE.MI': [[263, 288], [181, 194]], 'ZTS': [[78, 92], [39, 52]],
    'CAT': [[158, 176]], 'LR.PA': [[77.5, 80], [65, 68]], 'LIGHT.AS': [[13.9, 14.6]], 'ALO.PA': [[10, 11], [5.7, 7]], 'SK.PA': [[38, 43.5], [23, 27]],
  },
  '2026-10-30': {
    'ADYEN.AS': [[1640, 1740], [1070, 1170], [585, 715], [400, 440]], 'STLAP.PA': [[4.4, 5.6], [1.95, 2.3], [25, 26.5]], 'BESI.AS': [[75, 92]],
    'IDL.PA': [[300, 312], [235, 255], [450, 460]], 'DBG.PA': [[6.35, 6.8]], 'SAP.DE': [[138, 143]], 'ATE.PA': [[52, 56], [26, 32.5]], 'EQS.PA': [[19, 26]], 'FTNT': [[42, 46], [19, 25.5]],
    'VZ': [[22.5, 26.5]], 'PYPL': [[89, 94], [33, 39.5]], 'KOF.PA': [[17, 19], [7.2, 11]], 'ELEC.PA': [[125, 133], [80, 87]],
  },
  '2026-10-23': {
    'ML.PA': [[23.45, 26], [13.1, 17]], 'BOL.PA': [[2.8, 3.1]], 'BEN.PA': [[15.9, 16.7], [9.3, 9.8], [4.7, 5.6]], 'LSS.PA': [[11.7, 13.3]], 'RCO.PA': [[10, 23]],
  },
  '2026-10-16': {
    'MSFT': [[337, 367]], 'AMZN': [[156, 178], [83, 105]], 'META': [[453, 497]], 'AVGO': [[272, 294], [136, 162]], 'LLY': [[872, 922], [594, 644]], 'V': [[274, 297], [173, 194]],
    'INTC': [[69, 75.5], [46.3, 52.7]], 'MA': [[457, 480], [352, 374]],
  },
  '2026-10-09': {
    'ALHEX.PA': [[12, 14]], 'ARGX.BR': [[478, 517], [550, 570]], 'MMT.PA': [[8.6, 10.3]], 'UBI.PA': [[1.6, 2.7]], 'MNST': [[23.4, 27]], 'UBER': [[55, 61], [19, 24]], 'NK.PA': [[19.5, 24.7]],
    'OPM.PA': [[6.5, 8.3], [12.4, 13.3]],
  },
  '2026-10-02': {
    'SPIE.PA': [[35.3, 38], [28.7, 29.8]], 'TOM2.AS': [[2.1, 2.55]], 'URW.PA': [[82, 91]],
  },
  '2026-09-11': {
    'ABI.BR': [[59.5, 62], [45, 46.5], [28.5, 30]], 'COFA.PA': [[10, 11.8], [4, 5.8]], 'MEDCL.PA': [[16.8, 19]], 'BHP': [[94.5, 98], [67.3, 73.7]],
  },
  '2026-09-04': {
    'OSE.PA': [[2.6, 3.1]], 'XYL': [[73.5, 79], [50, 60]], 'BABA': [[52, 62]], 'PANW': [[212, 221], [119, 127], [87, 98]],
  },
  '2026-06-26': {
    'RI.PA': [[56, 61.7], [37, 46.5], [16, 22.5]], 'ITP.PA': [[13.4, 16.4]], 'BVI.PA': [[24.4, 24.9], [20.3, 21], [14.6, 15.6]], 'VETO.PA': [[33.5, 43]],
    'SW.PA': [[40.8, 46], [25.7, 29.7], [14.9, 18.8]], 'ERF.PA': [[44, 48.7], [24, 30]], 'RBT.PA': [[762, 775], [492, 560]], 'IPS.PA': [[31, 33.8], [15.4, 18.1]], 'SCHP.PA': [[62.5, 68.8]],
    'FR.PA': [[6.6, 8.9], [2.4, 3.9]], 'BN.PA': [[45.5, 47.2], [30.3, 34.3]], 'ACN': [[121, 139], [64, 83]], 'UNH': [[205, 273], [437, 450]], 'AXON': [[328, 340]], 'VIV.PA': [[2.85, 3]],
    'VLTSA.PA': [[5.75, 5.95]],
  },
  '2026-08-21': {
    'VEEV': [[153, 167]], 'ELIS.PA': [[16.4, 17]],
  },
  '2026-07-03': {
    'RMD': [[120.5, 135], [73.4, 89.8]], 'DXCM': [[8.6, 16.2]],
  },
  '2026-02-13': {
    'OR.PA': [[286, 301], [164, 178]], 'PUB.PA': [[65.5, 72]], 'ENX.PA': [[98, 106]],
  },
  '2025-12-12': {
    'AL2SI.PA': [[4.9, 5.35], [3.35, 3.7]], 'PATH': [[14.7, 16.2], [8.8, 10.6]], 'OLN': [[17.3, 18.6], [8, 10.5]], 'NBIS': [[66, 74.7]], 'AKE.PA': [[44, 54], [27, 30]], 'NKE': [[46.5, 57]],
    'TSM': [[134, 147]], 'WCN.TO': [[189, 199]], 'LULU': [[117, 130], [69, 81]], 'NVO': [[40, 47], [24.6, 30.4]],
  },
  '2025-10-31': {
    'BA': [[101, 119], [27, 40]], 'GOOGL': [[206, 209], [139, 143]], 'SOP.PA': [[99, 114], [44, 59.5]],
  },
};
/** Videos whose address is known. */
const VIDEOS: Record<string, string> = { '2026-06-26': '09T9t3l4bZw', '2026-12-18': 'cgTc-SoyquE', '2026-12-11': 'FpTKAw9UK74', '2026-12-04': 'ohwM66fLgMI', '2026-11-20': 'HMxWcYQqg3Q', '2026-11-13': 'KtpcwpkvnsE', '2026-11-06': 'ZsSb2fExAyg', '2026-10-30': 'dMwpdPCBtdg', '2026-10-23': 'U2Ze6er8tyc', '2026-10-16': '6AxOm0ifvWI', '2026-10-09': '0LA6516XoP4', '2026-02-13': '1xXLM7FnIoo', '2025-10-31': 'UDNFumsEqdE' };

/** The bands under the lows in the video of 13 February 2026 (approximate prices). Hermès is left out, broken in March 2026. */
const BANDS: Record<string, { at: number; line: Line }> = {
  'ML.PA': { at: 760, line: ['2009-03-01', 6.59, 0.0862, ['2009-03', '2011-09', '2020-03', '2022-09']] },
  'CAP.PA': { at: 872, line: ['2012-06-01', 26.3, 0.283, ['2012-06', '2020-03']] },
  'BVI.PA': { at: 1040, line: ['2009-03-01', 6.79, 0.0668, ['2009-03', '2020-03']] },
  'MC.PA': { at: 1258, line: ['2009-03-01', 39.5, 1.06, ['2009-03', '2016-06']] },
  'AC.PA': { at: 1406, line: ['2008-11-01', 15.9, 0.031, ['2008-11', '2011-11', '2020-10', '2022-09']] },
  'OR.PA': { at: 1591, line: ['2009-03-01', 44.5, 0.809, ['2009-03', '2011-09']] },
  'BN.PA': { at: 1776, line: ['2000-03-01', 21.7, 0.0915, ['2000-03', '2003-03', '2009-03', '2020-10', '2022-10']] },
  'ENX.PA': { at: 1813, line: ['2016-11-01', 31.3, 0.399, ['2016-11', '2018-12', '2022-09', '2023-08']] },
  'ERF.PA': { at: 2072, line: ['2018-12-01', 29.2, 0.272, ['2018-12', '2023-10', '2024-11', '2025-04']] },
  'LR.PA': { at: 2294, line: ['2008-11-01', 10.9, 0.262, ['2008-11', '2020-03']] },
  'SAF.PA': { at: 2405, line: ['2009-03-01', 10.4, 0.331, ['2009-03', '2020-03']] },
  'FGR.PA': { at: 2442, line: ['2011-12-01', 16.7, 0.292, ['2011-12', '2020-03']] },
};

/** The day the splits of every title above were checked: these prices already count the ones before it. */
const CHECKED = '2026-12-28';
export interface SplitEvent { date: string; from: number; to: number }
/** From which day a split or free shares change the prices of a drawing, null when the title has none. */
export function splitsFrom(symbol: string): string | null {
  const v = videoOf(symbol);
  return !v && !BANDS[symbol] ? null : v && v.date > CHECKED ? v.date : CHECKED;
}
/** Yahoo divides every past price on that day: the prices read in the video follow. */
const sharesSince = (symbol: string, splits: SplitEvent[]) => { const day = splitsFrom(symbol); return splits.reduce((k, s) => (day && s.date > day ? (k * s.to) / s.from : k), 1); };
const lineIn = ([m, price, slope, held]: Line, k: number): Line => [m, price / k, slope / k, held];
const upIn = (up: VideoDrawing['up'], k: number): VideoDrawing['up'] => up && [up[0] / k, up[1]];
/** The drawing of a title, in today's shares. */
export function drawingOf(symbol: string, splits: SplitEvent[]): VideoDrawing | null {
  const v = videoOf(symbol), k = sharesSince(symbol, splits);
  return !v || k === 1 ? v : { ...v, zones: v.zones.map(([lo, hi]) => [lo / k, hi / k]), line: v.line && lineIn(v.line, k), up: upIn(v.up, k) };
}

/** The drawing of a title in the most recent video that shows it, null when none does. */
export function videoOf(symbol: string): VideoDrawing | null {
  if (FULL[symbol]) return FULL[symbol];
  for (const [date, titles] of Object.entries(ZONES)) if (titles[symbol]) return { date, video: VIDEOS[date], zones: titles[symbol] };
  return null;
}

/**
 * A drawing without the supports a month has closed below since (by 5%), null when none is left. From one video to the
 * next he drew again 45 of the 68 zones still under the price, 6 of the 28 the price had gone through (2024 to 2026).
 */
export function standing(v: VideoDrawing | null, months: { date: string; close: number }[]): VideoDrawing | null {
  if (!v) return null;
  const drawn = months.filter((m) => m.date.slice(0, 7) <= v.date.slice(0, 7)).pop(), since = months.filter((m) => m.date.slice(0, 7) > v.date.slice(0, 7));
  const zones = v.zones.filter(([lo]) => !drawn || drawn.close < lo || since.every((m) => m.close >= lo * 0.95));
  return zones.length === v.zones.length ? v : zones.length ? { ...v, zones } : null;
}

/** The band under the lows drawn in a video: the one of the last drawing, else the last one known. Null once a month has closed below it by 5%. */
export interface VideoBand { date: string; video?: string; at?: number; line: Line; up?: VideoDrawing['up'] }
export function bandOf(symbol: string, months: { date: string; close: number }[], splits: SplitEvent[] = []): VideoBand | null {
  const v = drawingOf(symbol, splits), k = sharesSince(symbol, splits), b: VideoBand | null = v?.line ? { ...v, line: v.line } : BANDS[symbol] ? { date: '2026-02-13', video: VIDEOS['2026-02-13'], at: BANDS[symbol].at, line: lineIn(BANDS[symbol].line, k) } : null;
  if (!b) return null;
  const month = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7), [from, price, slope] = b.line;
  return months.some((m) => m.date.slice(0, 7) > b.date.slice(0, 7) && m.close < (price + slope * (month(m.date) - month(from))) * 0.95) ? null : b;
}
