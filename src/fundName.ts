const ACRONYMS = /^(MSCI|USA|US|UK|EM|EMU|ESG|SRI|CTB|PAB|EUR|USD|GBP|JPY|CHF|ETF|UCITS|S&P|CAC|DAX|FTSE|NASDAQ|II|III|IV|V?I{1,3}|PEA)$/;
/** What the statements of insurers and the funds' official names carry, and says nothing about the fund itself. */
const NOISE = /^(UCITS|ETF|PLC|CTB)$/i;

/**
 * Short name of a fund written in capitals on an insurer's statement:
 * « PD-ISHARES II PLC - ISHARES USD CORP BOND ESG SRI UCITS ETF » → « USD Corp Bond ESG SRI ». Any other name is left as it is.
 */
export function fundName(name: string): string {
  if (!/^PD-/.test(name) && !/^ISHARES [^a-z]+$/.test(name)) return name;
  const parts = name.replace(/^PD-/, '').split(/\s+-\s+/);
  if (parts.length > 1 && /^ISHARES( [IVX]+)?( PLC)?$/i.test(parts[0])) parts.shift();
  const words = parts.join(' ').replace(/^ISHARES( [IVX]+(?=\s))?\s+/i, '').split(/\s+/).filter((w) => !NOISE.test(w));
  const out = words.map((w) => (ACRONYMS.test(w) || /\d/.test(w) ? w : w.replace(/[A-ZÀ-Ý]+/g, (x) => x[0] + x.slice(1).toLowerCase()))).join(' ');
  return out || name;
}

/** The short names of a list. Two funds left with the same one also show the words that set them apart in their full names. */
export function fundNames(names: string[]): Map<string, string> {
  const short = new Map(names.map((n) => [n, fundName(n)]));
  return new Map(names.map((n) => {
    const mine = short.get(n)!, twins = names.filter((x) => x !== n && short.get(x) === mine);
    if (!twins.length) return [n, mine];
    const own = n.split(/\s+/).filter((w) => twins.some((x) => !x.split(/\s+/).includes(w)));
    return [n, own.length ? `${mine} (${own.join(' ')})` : mine];
  }));
}
