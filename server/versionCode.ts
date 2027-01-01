/**
 * The code of a version, asked before it is installed. It comes from the .exe itself (its SHA-256), and Claude gives it in
 * Aubin's project, never on GitHub: someone who takes over the GitHub account can publish another .exe with its own
 * fingerprint, but that .exe has another code. Same alphabet as the recovery key: no letter that looks like a figure.
 */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 16;

/** "1A2B-3C4D-5E6F-7G8H": the first 80 bits of a SHA-256. */
export function versionCode(sha: string): string {
  const bits = BigInt(`0x${sha.slice(0, 20)}`);
  const all = Array.from({ length: LENGTH }, (_, i) => LETTERS[Number((bits >> BigInt(5 * (LENGTH - 1 - i))) & 31n)]).join('');
  return all.match(/.{4}/g)!.join('-');
}

/** As pasted or typed by hand: spaces, small letters, O for 0, I or L for 1. */
export const isCodeOf = (typed: unknown, sha: string): boolean =>
  typeof typed === 'string' && /^[a-f0-9]{64}$/.test(sha) && typed.toUpperCase().replace(/[\s\-–—]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1') === versionCode(sha).replace(/-/g, '');
