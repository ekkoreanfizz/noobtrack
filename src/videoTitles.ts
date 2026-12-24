import { store } from '@/store';
import type { Chapter } from '@/feeds';
import { MORE_NAMES } from '@/titleNames';

/**
 * Titles studied in the Friday video, read from its table of contents: « 04:52 BIOMÉRIEUX » (one title per
 * chapter) or « 54:04 ASML/SAF/TTE » (several, by name or by code). No AI: a table of names, each symbol
 * checked on Yahoo Finance (December 2026), then a search of the exact name for the others. A title that is not
 * recognized stays a plain name, never a guess.
 */
export interface VideoTitle { /** As the author wrote it. */ label: string; symbol: string | null; at: number; time: string }

const NAMES = [
  'AMD|AMD;META|META',
  '2CRSI|AL2SI.PA;ABBVIE|ABBV;ABN AMRO|ABN.AS;ACCOR|AC.PA;ADP|ADP.PA;ADYEN|ADYEN.AS;AIR FRANCE|AF.PA;AIR LIQUIDE|AI.PA;AIRBUS|AIR.PA;ALPHABET|GOOGL',
  'ALSTOM|ALO.PA;ALTEN|ATE.PA;AMAZON|AMZN;AMERIPRISE|AMP;AMUNDI|AMUN.PA;ANTHROPIC|ANT;APPLE|AAPL;APPLIED MATERIALS|AMAT;ARAMIS|ARAMI.PA;ARKEMA|AKE.PA',
  'ASML|ASML.AS;AXA|CS.PA;BEKAERT|BEKB.BR;BEKB|BEKB.BR;BERKSHIRE|BRK-B;BIOMERIEUX|BIM.PA;BIOPHYTIS|ALBPS.PA;BNP PARIBAS|BNP.PA;BOOKING|BKNG;BOUYGUES|EN.PA',
  'BROADCOM|AVGO;BUREAU VERITAS|BVI.PA;CAPGEMINI|CAP.PA;CAPITAL B|ALCPB.PA;CARREFOUR|CA.PA;CATERPILLAR|CAT;CISCO|CSCO;CITIGROUP|C;CLARIANE|CLARI.PA',
  'COGNIZANT|CTSH;CREDIT AGRICOLE|ACA.PA;DANONE|BN.PA;DASSAULT|DSY.PA;DASSAULT AVIATION|AM.PA;EDENRED|EDEN.PA;EIFFAGE|FGR.PA;ELI LILLY|LLY;ELIOR|ELIOR.PA',
  'ENGIE|ENGI.PA;ENR|ENR.DE;ESSILOR|EL.PA;EUROFINS|ERF.PA;EXPEDIA|EXPE;FDJ|FDJU.PA;FERRARI|RACE.MI;GE AEROSPACE|GE;GECINA|GFC.PA;GENFIT|GNFT.PA',
  'GETLINK|GET.PA;GILEAD|GILD;GOOGLE|GOOGL;HERMES|RMS.PA;HP|HPQ;HUMANA|HUM;INTEL|INTC;INVENTIVA|IVA.PA;IPSEN|IPN.PA;JOHNSON|JNJ;JPMORGAN|JPM;KERING|KER.PA',
  'KLA|KLAC;KLEPIERRE|LI.PA;L OREAL|OR.PA;LEGRAND|LR.PA;LOCKHEED|LMT;LVMH|MC.PA;MARVELL|MRVL;MASTERCARD|MA;MICHELIN|ML.PA;MICRON|MU;MICROSOFT|MSFT',
  'NANOBIOTIX|NANO.PA;NEBIUS|NBIS;NETFLIX|NFLX;NEURONES|NRO.PA;NEXANS|NEX.PA;NEXITY|NXI.PA;NORDISK|NOVO-B.CO;NOVO NORDISK|NOVO-B.CO;NVIDIA|NVDA',
  'ODET|ODET.PA;ONSEMI|ON;ORACLE|ORCL;ORANGE|ORA.PA;PALANTIR|PLTR;PERNOD|RI.PA;PROSUS|PRX.AS;PUBLICIS|PUB.PA;QUALCOMM|QCOM;RENAULT|RNO.PA;REXEL|RXL.PA',
  'RHEINMETALL|RHM.DE;RIBER|ALRIB.PA;RUBIS|RUI.PA;SAFRAN|SAF.PA;SAINT GOBAIN|SGO.PA;SALESFORCE|CRM;SANOFI|SAN.PA;SCHNEIDER|SU.PA;SCOR|SCR.PA;SEB|SK.PA',
  'SIEMENS ENERGY|ENR.DE;SIGNIFY|LIGHT.AS;SOCIETE GENERALE|GLE.PA;SODEXO|SW.PA;SOITEC|SOI.PA;SOPRA|SOP.PA;SPACEX|SPCX;SPIE|SPIE.PA;ST GOBAIN|SGO.PA',
  'STELLANTIS|STLAP.PA;STIF|ALSTI.PA;STM|STMPA.PA;STMICRO|STMPA.PA;TELEPERFORMANCE|TEP.PA;TESLA|TSLA;TEXAS INSTRUMENTS|TXN;THALES|HO.PA;TOTAL|TTE.PA',
  'TOTALENERGIES|TTE.PA;TRANSDIGM|TDG;TUI|TUI1.DE;UBISOFT|UBI.PA;UNIBAIL|URW.PA;UNIFY|ALUNI.PA;VALEO|FR.PA;VALLOUREC|VK.PA;VEOLIA|VIE.PA;VINCI|DG.PA',
  'VISA|V;VIVENDI|VIV.PA;WALMART|WMT;WOLTERS|WKL.AS;WOLTERS KLUWER|WKL.AS;WORLDLINE|WLN.PA;ZOETIS|ZTS',
  'COREWEAVE|CRWV;WAVESTONE|WAVE.PA;EXOSENS|EXENS.PA;ERAMET|ERA.PA;OVH|OVH.PA;EUTELSAT|ETL.PA;ATOS|ATO.PA;ADIDAS|ADS.DE;SWORD|SWP.PA;FORVIA|FRVIA.PA',
  'ENTECH|ALESE.PA;TAKE TWO|TTWO;ROCKET LAB|RKLB;MANITOU|MTU.PA;AMG|AMG.AS;SARTORIUS|DIM.PA;ECONOCOM|ECONB.BR;VUSION|VU.PA;OHB|OHB.DE;TONIES|TNIE.DE',
  'INFINEON|IFX.DE;COMMERZBANK|CBK.DE;GTT|GTT.PA;BOURSE DIRECT|BSD.PA;TSMC|TSM;DISNEY|DIS;EQUASENS|EQS.PA;BOLLORE|BOL.PA;LAURENT PERRIER|LPE.PA;ARES|ARES',
  'ADOBE|ADBE;SOFI|SOFI;THEON|THEON.AS;IT LINK|ALITL.PA;SAP|SAP.DE;SIEMENS|SIE.DE;ALLIANZ|ALV.DE;NOKIA|NOKIA.HE;NIKE|NKE;STARBUCKS|SBUX;PAYPAL|PYPL',
  'COCA COLA|KO;MCDONALD|MCD;PFIZER|PFE;UNITEDHEALTH|UNH;ESTEE LAUDER|EL;INTERPARFUMS|ITP.PA;VIRBAC|VIRP.PA;TRIGANO|TRI.PA;BENETEAU|BEN.PA;FNAC|FNAC.PA',
  'M6|MMT.PA;TF1|TFI.PA;COFACE|COFA.PA;COVIVIO|COV.PA;ICADE|ICAD.PA;IMERYS|NK.PA;JCDECAUX|DEC.PA;REMY COINTREAU|RCO.PA;SOLVAY|SOLB.BR;SYENSQO|SYENS.BR',
  'VALNEVA|VLA.PA;VERALLIA|VRLA.PA;WENDEL|MF.PA;EURAZEO|RF.PA;EURONEXT|ENX.PA;DERICHEBOURG|DBG.PA;PLUXEE|PLX.PA;ELIS|ELIS.PA;ID LOGISTICS|IDL.PA',
  'LECTRA|LSS.PA',
].join(';');
const pairs = (s: string) => s.split(';').map((x) => x.split('|') as [string, string]);
const VIDEO = new Map(pairs(NAMES));
const TABLE = new Map([...pairs(MORE_NAMES), ...VIDEO]);
/** Every checked name (in capitals, no accent) and its symbol. */
export const KNOWN_NAMES: [string, string][] = [...TABLE];
const KEYS = [...TABLE.keys()].sort((a, b) => b.length - a.length);
/** Codes as the author writes them in a group (« SAF », « MC »). « OR » is left out: it also means gold. Paris wins (« EL » = EssilorLuxottica). */
const CODES = new Map([...VIDEO.values()].sort((a, b) => Number(a.endsWith('.PA')) - Number(b.endsWith('.PA'))).map((s) => [s.split('.')[0], s] as const).filter(([c]) => c.length >= 2 && c !== 'OR'));
for (const c of 'NVDA SMCI AAPL AVGO INTC TSLA CRWV MRVL LULU ASTS COST SNDK BSX MSFT AMZN META GOOGL NFLX ORCL AMD PLTR NBIS'.split(' ')) CODES.set(c, c);
/** Words of a group that are indices or themes, not titles. */
const NOT_TITLES = new Set(['CAC', 'CAC 40', 'SMALL', 'MID', 'CAC SMALL', 'CAC MID', 'CAC MID 60', 'DAX', 'SP500', 'S P 500', 'NASDAQ', 'DOW', 'RUSSELL', 'OR', 'ARGENT', 'PETROLE', 'BITCOIN', 'BTC', 'ETH', 'MACRO', 'TAUX', 'VIX']);

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

function known(name: string, grouped: boolean): string | null {
  const key = KEYS.find((k) => name === k || name.startsWith(`${k} `));
  return (grouped ? CODES.get(name) : undefined) ?? (key ? TABLE.get(key)! : null);
}

/** The titles of a table of contents, in order, each one once. */
export function titlesOf(chapters: Chapter[]): VideoTitle[] {
  const parts = chapters.map((c) => {
    const names = c.title.replace(/^\s*(bonus\s*:|achats?\s|ventes?\s)\s*/i, '').split('/').map((x) => x.trim()).filter(Boolean);
    return { c, grouped: names.length > 1, names };
  });
  const hit = parts.map((p) => p.names.some((n) => known(plain(n), p.grouped)));
  const first = hit.indexOf(true);
  const out: VideoTitle[] = [];
  const seen = new Set<string>();
  parts.forEach((p, i) => {
    // An unknown name alone is a theme (« MACRO », « IMAGE »); in a group after the first known title, it is a title.
    const group = p.grouped && i > first && !p.names.some((n) => NOT_TITLES.has(plain(n)));
    if (first < 0 || (!hit[i] && !group)) return;
    for (const n of p.names) {
      const key = plain(n);
      if (!key || NOT_TITLES.has(key)) continue;
      const symbol = known(key, p.grouped);
      const id = symbol ?? key;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ label: n, symbol, at: p.c.at, time: p.c.time });
    }
  });
  return out;
}

/** Where a listing is preferred, for a name that is not in the table. */
const PLACES = ['.PA', '.AS', '.BR', '.DE', '.MI', '.MC', ''];
/** Among search results, the share whose name starts with exactly this name (null: none, never the nearest one). */
export function sameName(label: string, results: { symbol: string; name: string; type?: string }[]): string | null {
  const key = plain(label);
  if (key.length < 3) return null;
  const ok = results.filter((r) => r.type === 'Action' && `${plain(r.name)} `.startsWith(`${key} `));
  for (const p of PLACES) { const hit = ok.find((r) => (p ? r.symbol.endsWith(p) : !r.symbol.includes('.'))); if (hit) return hit.symbol; }
  return null;
}
/** Symbols of the names that are not in the table, searched on Yahoo Finance once and kept on this computer. */
const FOUND = 'noobtrack-titres-video';
export async function searchTitles(titles: VideoTitle[]): Promise<Record<string, string>> {
  let found: Record<string, string> = {};
  try { found = JSON.parse(store.getItem(FOUND) ?? '{}') ?? {}; } catch { /* searched again */ }
  await Promise.all(titles.filter((t) => !t.symbol && !found[plain(t.label)]).map(async (t) => {
    try {
      const r = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: t.label }) });
      const s = sameName(t.label, (await r.json()).results ?? []);
      if (s) found[plain(t.label)] = s;
    } catch { /* stays without a chart */ }
  }));
  try { store.setItem(FOUND, JSON.stringify(found)); } catch { /* not kept */ }
  return found;
}

const WRITTEN: Record<string, string> = { TOTALENERGIES: 'TotalEnergies', BIOMÉRIEUX: 'bioMérieux', 'BNP PARIBAS': 'BNP Paribas', 'GE AEROSPACE': 'GE Aerospace', 'KLA CORPORATION': 'KLA', JPMORGAN: 'JPMorgan', SPACEX: 'SpaceX', 'ABN AMRO': 'ABN AMRO', TRANSDIGM: 'TransDigm', ABBVIE: 'AbbVie', STMICROELECTRONICS: 'STMicroelectronics', 'TOTAL ENERGIES': 'TotalEnergies' };
/** « SCHNEIDER ELECTRIC » → « Schneider Electric »; short codes (« LVMH », « SAF ») stay as they are. */
export const titleLabel = (s: string) => WRITTEN[s.toUpperCase()] ?? (s.length <= 4 || s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[\s\-/&.])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()));
