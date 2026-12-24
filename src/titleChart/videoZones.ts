/*
 * Zones read by eye on the monthly charts of Le Podcast de la Bourse: prices are therefore
 * approximate. Monthly drawings only, the most recent video of each title. `line`: the band under the lows
 * [month, price, a month's slope, contacts]; `up`: how far above it its parallel over the tops was drawn, and its contacts.
 */
export interface VideoDrawing { date: string; video?: string; at?: number; zones: [number, number][]; line?: [string, number, number, string[]]; up?: [number, string[]] }

const FULL: Record<string, VideoDrawing> = {
  'SU.PA': { date: '2026-12-18', video: 'cgTc-SoyquE', at: 2095, zones: [[205.5, 214.2], [159.4, 175.3], [106.4, 123.3]], line: ['2020-03-01', 60.3, 1.81, ['2020-03', '2022-09', '2023-10', '2025-04']], up: [85, ['2022-01', '2024-06']] },
  '^FCHI': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 3245, zones: [[7475, 7655], [6705, 6895]], line: ['2020-04-01', 4203, 44.5, ['2020-04', '2022-09', '2025-04']] },
  'AIR.PA': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 3665, zones: [[115, 122.5], [80, 87.5]], line: ['2020-03-01', 47, 1.325, ['2020-03', '2022-09', '2024-10', '2025-04']] },
  'DG.PA': { date: '2026-12-04', video: 'ohwM66fLgMI', at: 4185, zones: [[96.5, 101.5]], line: ['2008-10-01', 21, 0.249, ['2008-10', '2011-11', '2012-06', '2013-03', '2014-10', '2020-03']], up: [49, ['2020-01', '2023-04', '2024-03']] },
  'NRO.PA': { date: '2026-11-06', video: 'ZsSb2fExAyg', at: 4632, zones: [[28.3, 29.8], [39.7, 40.3]], line: ['2009-03-01', 4.26, 0.101, ['2009-03', '2011-12', '2013-04', '2020-03']] },
  'AI.PA': { date: '2026-11-20', video: 'HMxWcYQqg3Q', at: 3962, zones: [[134.8, 143.1]], line: ['2009-06-01', 27.6, 0.331, ['2009-03', '2016-02', '2020-03']] },
};
/** Zones alone, by date of the video. */
const ZONES: Record<string, Record<string, [number, number][]>> = {
  '2026-12-04': {
    'HO.PA': [[210, 215], [273, 278]], 'EDEN.PA': [[18.2, 19.8], [12.7, 15], [29.4, 30.8]], 'WAVE.PA': [[14.2, 17], [3.8, 6.9]], 'ERA.PA': [[9, 14]], 'ETL.PA': [[1.13, 1.38]],
    'ADS.DE': [[79, 95]], 'EL.PA': [[81, 98]], 'FRVIA.PA': [[5.3, 6.2]], 'SWP.PA': [[28.5, 30.3], [19.3, 21], [8.7, 11.5]], 'TTWO': [[174, 185], [85, 101]],
  },
  '2026-11-20': {
    'ADP.PA': [[83.5, 91], [58.5, 66.5]], 'AC.PA': [[33.7, 35.6]], 'DIM.PA': [[141, 152], [50, 80], [202, 216]], 'PRX.AS': [[31.7, 35], [18.3, 21.6]], 'ODET.PA': [[985, 1090], [480, 580]],
    'GTT.PA': [[113.5, 120.5]], 'NXI.PA': [[5.2, 6.6]], 'DIS': [[78.5, 82], [27, 37], [122.5, 126]], 'MRVL': [[92, 112]],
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
    'RI.PA': [[56, 61.7], [37, 46.5], [16, 22.5]], 'ITP.PA': [[17, 20.8], [6.3, 9.7]], 'BVI.PA': [[24.4, 24.9], [20.3, 21], [14.6, 15.6]], 'VETO.PA': [[33.5, 43]],
    'SW.PA': [[40.8, 46], [25.7, 29.7], [14.9, 18.8]], 'ERF.PA': [[44, 48.7], [24, 30]], 'RBT.PA': [[762, 775], [492, 560]], 'IPS.PA': [[31, 33.8], [15.4, 18.1]], 'SCHP.PA': [[62.5, 68.8]],
    'FR.PA': [[6.6, 8.9], [2.4, 3.9]], 'BN.PA': [[45.5, 47.2], [30.3, 34.3]], 'ACN': [[121, 139], [64, 83]], 'UNH': [[205, 273], [437, 450]], 'AXON': [[328, 340]], 'VIV.PA': [[2.85, 3]],
    'VLTSA.PA': [[5.75, 5.95]],
  },
};
/** Videos whose address is known. */
const VIDEOS: Record<string, string> = { '2026-12-18': 'cgTc-SoyquE', '2026-12-04': 'ohwM66fLgMI', '2026-11-20': 'HMxWcYQqg3Q', '2026-11-06': 'ZsSb2fExAyg' };

/** The drawing of a title in the most recent video that shows it, null when none does. */
export function videoOf(symbol: string): VideoDrawing | null {
  if (FULL[symbol]) return FULL[symbol];
  for (const [date, titles] of Object.entries(ZONES)) if (titles[symbol]) return { date, video: VIDEOS[date], zones: titles[symbol] };
  return null;
}
