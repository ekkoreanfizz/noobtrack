/**
 * Which broad index a fund tracks, when State Street publishes that index's sectors and countries every day
 * (`server/indexFunds.ts`). justETF sorts companies its own way (more « Technologie », no « Communication »…):
 * its sectors can't be added to the GICS ones of the other lines, so it only serves for the funds not found here.
 */
export interface FundIndex { id: string; label: string; /** The fund tracks another, very close index: said to the user. */ near?: string }

/** What may follow the index in a fund's name: its wrapper, never a variant (« MSCI World Technology », « S&P 500 ESG »…). */
const END = String.raw`(?=\s*(?:$|[()\-–,]|II\b|UC|ETF|SWAP|INDEX|PEA|EUR|USD|ACC|DIST|NET|TOTAL|TR\b|R\b))`;
const VARIANT = /ESG|SRI|\bPAB\b|\bCTB\b|SMALL|\bMID\b|VALUE|GROWTH|MOMENTUM|QUALITY|MIN(IMUM)?\s*VOL|ISLAMIC|CLIMATE|PARIS|TRANSITION|EQUAL|DIVIDEND|SCREENED|ADVANCED|SECTOR|\bEX\b|HEDGED|LEVERAGED|DAILY|SHORT|2X|INVERSE/i;
const rule = (s: string) => new RegExp(s + END, 'i');
const ACWI = String.raw`(?:ACWI|ALL\s*COUNTRY\s*WORLD)`;

const RULES: [RegExp, FundIndex][] = [
  [rule(String.raw`MSCI\s*WORLD`), { id: 'world', label: 'MSCI World' }],
  [rule(String.raw`MSCI\s*${ACWI}`), { id: 'acwi', label: 'MSCI ACWI' }],
  [rule(String.raw`MSCI\s*${ACWI}\s*(?:IMI|INVESTABLE\s*MARKET)`), { id: 'acwi-imi', label: 'MSCI ACWI IMI' }],
  [rule(String.raw`FTSE\s*ALL-?\s*WORLD`), { id: 'acwi', label: 'MSCI ACWI', near: 'FTSE All-World' }],
  [rule(String.raw`PRIME\s*ALL\s*COUNTRY\s*WORLD`), { id: 'acwi', label: 'MSCI ACWI', near: 'Solactive monde entier' }],
  [rule(String.raw`S\s*&\s*P\s*500`), { id: 'sp500', label: 'S&P 500' }],
  [rule(String.raw`MSCI\s*EUROPE`), { id: 'europe', label: 'MSCI Europe' }],
  [rule(String.raw`MSCI\s*EMU`), { id: 'emu', label: 'MSCI EMU' }],
  [rule(String.raw`MSCI\s*JAPAN`), { id: 'japan', label: 'MSCI Japan' }],
  [rule(String.raw`MSCI\s*(?:EM|EMERGING(?:\s*MARKETS)?)`), { id: 'em', label: 'MSCI Emerging Markets' }],
  [rule(String.raw`MSCI\s*(?:EM|EMERGING\s*MARKETS)\s*IMI`), { id: 'em', label: 'MSCI Emerging Markets', near: 'MSCI EM IMI' }],
];
const SMALL: [RegExp, FundIndex] = [rule(String.raw`MSCI\s*WORLD\s*SMALL\s*CAP`), { id: 'world-small', label: 'MSCI World Small Cap' }];

/** ETFs whose index is certain whatever the name on the line (justETF pages read on 29 December 2026). */
const BY_ISIN: Record<string, string> = {
  FR001400U5Q4: 'world', FR0011869353: 'world', LU1681043599: 'world', IE00B4L5Y983: 'world', IE00BFY0GT14: 'world', IE0002XZSHO1: 'world',
  IE00B6R52259: 'acwi', IE00B5BMR087: 'sp500', FR0011871128: 'sp500', IE00B4K48X80: 'europe', IE00B4L5YC18: 'em', IE00BF4RFH31: 'world-small',
};
const LABELS = new Map([...RULES, SMALL].filter(([, x]) => !x.near).map(([, x]) => [x.id, x]));

export function indexFromName(name?: string | null): FundIndex | undefined {
  const n = (name ?? '').trim();
  if (SMALL[0].test(n) && !VARIANT.test(n.replace(/SMALL/i, ''))) return SMALL[1];
  return VARIANT.test(n) ? undefined : RULES.find(([re]) => re.test(n))?.[1];
}
export const fundIndex = (h?: { isin?: string | null; name?: string | null } | null): FundIndex | undefined =>
  LABELS.get(BY_ISIN[(h?.isin ?? '').trim().toUpperCase()] ?? '') ?? indexFromName(h?.name);
