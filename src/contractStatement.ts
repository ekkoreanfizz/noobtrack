/**
 * Reading a life-insurance / PER "relevé de situation" (tested on Oradéa Vie / BoursoBank MATLA).
 * Its PDF has no usable text: pages are read by OCR, and this module works on the OCR lines.
 * It is accepted only if the supports add up to the "Valeur de votre épargne" printed.
 */

export interface StatementLine {
  name: string;
  isin?: string;
  /** Number of units of account (UC). */
  units: number;
  /** Value of the line in euros on the statement date. */
  value: number;
}

export interface ContractStatement {
  /** AAAA-MM-JJ */
  date: string;
  contract?: string;
  /** "prudent" | "equilibre" | "dynamique" when the contract is in managed mode. */
  profile?: string;
  /** Total paid in since the opening (net of entry fees). */
  paidIn: number;
  value: number;
  lines: StatementLine[];
  /** Payments listed for the period. */
  payments: { date: string; amount: number }[];
  /** Sum of the lines equals the printed value (within 2 cents). */
  balanced: boolean;
  sumLines: number;
}

export class ContractStatementError extends Error {}

const NUM = String.raw`(?:\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+),\d{2}`;
const toNum = (s: string) => Number(s.replace(/[ .\u00a0\u202f]/g, '').replace(',', '.'));
const toIso = (d: string) => { const [j, m, a] = d.split('/'); return `${a}-${m}-${j}`; };
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ── ISIN: the last digit is a check digit, which lets OCR slips (O/0, S/5…) be repaired ── */

export function isinValid(isin: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  const digits = isin.split('').map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const LOOKALIKE: Record<string, string[]> = { O: ['0'], '0': ['O'], I: ['1'], '1': ['I'], L: ['1'], S: ['5'], '5': ['S'], B: ['8'], '8': ['B'], Z: ['2'], '2': ['Z'], G: ['6'], Q: ['0'], U: ['0'], D: ['0'] };

/** A valid ISIN from an OCR'd one: as read, else with look-alike characters swapped (at most 2). */
export function repairIsin(raw: string): string | undefined {
  let s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  // OCR reads the country's I as 1 or l, and the zeros after it as O (IEOOB… for IE00B…): the check
  // digit can accept both, so these fixed spots are corrected before anything else.
  if (/^[1L]E/.test(s)) s = `I${s.slice(1)}`;
  if (/^(IE|FR|LU|DE|NL|BE|AT|FI|ES|IT|PT|GB|JE)/.test(s)) s = s.slice(0, 2) + s.slice(2, 4).replace(/O/g, '0') + s.slice(4);
  const tries = new Set<string>();
  for (const cand of [s, s.length === 13 ? s.replace(/O(?=\d*$)|O/, '') : s]) if (cand.length === 12) tries.add(cand);
  // A doubled letter read for a zero (IE00OU… for IE000U…): try dropping one character too.
  if (s.length === 13) for (let i = 2; i < 13; i++) tries.add(s.slice(0, i) + s.slice(i + 1));
  for (const t of tries) {
    if (isinValid(t)) return t;
    const spots = [...t].map((c, i) => (i >= 2 && LOOKALIKE[c] ? i : -1)).filter((i) => i >= 0);
    for (const i of spots) for (const a of LOOKALIKE[t[i]]) { const v = t.slice(0, i) + a + t.slice(i + 1); if (isinValid(v)) return v; }
    for (let x = 0; x < spots.length; x++) for (let y = x + 1; y < spots.length; y++) {
      for (const a of LOOKALIKE[t[spots[x]]]) for (const b of LOOKALIKE[t[spots[y]]]) {
        const arr = [...t]; arr[spots[x]] = a; arr[spots[y]] = b;
        const v = arr.join('');
        if (isinValid(v)) return v;
      }
    }
  }
  return undefined;
}

/** Words of a name, for matching a statement row with the ISIN list. */
const words = (s: string) => new Set(plain(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').split(' ').filter((w) => w.length > 1 && !['PD', 'UC'].includes(w)));
const jaccard = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n || 1); };

/** Drops OCR noise at the start of a line (bits of the page's side logo: "z", "ay", "p>)"…). */
const cleanStart = (s: string) => {
  const t = s.trim().split(/\s+/);
  while (t.length && !/^[A-Z0-9][A-Z0-9()&'.-]+$/.test(t[0])) t.shift();
  return t.join(' ');
};

/** "PD-ISHARES … UCITS ETF - BLACKROCK ASSET MGT IRELAND - 4/7**" → "PD-ISHARES … UCITS ETF". */
function displayName(text: string): string {
  const parts = text.split(/\s+-\s+/);
  while (parts.length > 1 && /\/7|ASSET|MGT|MANAGEMENT|INVESTOR|GESTION|IRELAND|LUXEMBOURG|\bSA\b|\bAM\b/i.test(parts[parts.length - 1])) parts.pop();
  return parts.join(' - ').trim();
}

export function parseContractStatement(pages: string[][]): ContractStatement {
  const lines = pages.flat().map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const all = lines.join('\n');
  const head = /CONTRAT\s+([A-Z0-9 ]+?)\s+AU\s+(\d{2}\/\d{2}\/\d{4})/i.exec(all);
  if (!head) throw new ContractStatementError('Ce fichier ne ressemble pas à un relevé de situation d’assurance vie ou de PER.');
  const date = toIso(head[2]);
  const paid = new RegExp(`Total des versements\\s+(${NUM})`, 'i').exec(all);
  const val = new RegExp(`Valeur de votre [ée]pargne au \\d{2}/\\d{2}/\\d{4}\\s+(${NUM})`, 'i').exec(all);
  if (!paid || !val) throw new ContractStatementError('Total des versements ou valeur de l’épargne introuvable dans le relevé.');
  const profile = /PILOTAGE[\s\S]{0,60}?(PRUDENT|EQUILIBRE|DYNAMIQUE)/i.exec(plain(all))?.[1]?.toLowerCase();

  const payments: { date: string; amount: number }[] = [];
  for (const m of plain(all).matchAll(new RegExp(`versement de (${NUM}) EUR en date du (\\S{1,5})\\s+(${MONTHS.join('|')})\\s+(\\d{4})`, 'gi'))) {
    const day = Number((/\d+/.exec(m[2]) ?? ['1'])[0]) || 1;
    payments.push({ date: `${m[4]}-${String(MONTHS.indexOf(m[3].toLowerCase()) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, amount: toNum(m[1]) });
  }

  // ISIN list: lines that start with an ISIN (after possible noise), with the support's full name.
  const isinList: { isin: string; text: string }[] = [];
  for (const l of lines) {
    const m = /^\W{0,4}\S{0,2}\s?([A-Z1l][A-Z][0-9A-Z]{2}[0-9A-Z ]{7,10}[0-9A-Z])\s+-\s+(.+)$/.exec(l);
    if (!m) continue;
    const isin = repairIsin(m[1]);
    if (isin && !isinList.some((x) => x.isin === isin)) isinList.push({ isin, text: m[2] });
  }

  // Situation table: "<name…> <value> € <unit price> € <units> UC", names sometimes on two lines.
  const row = new RegExp(`^(.*?)\\s*(${NUM})\\s*€\\s+(\\S+)\\s*€?\\s+(\\d{1,3}(?:[ .\\u00a0]\\d{3})*,\\d{1,4})\\s*UC\\b`, 'i');
  const rows: { name: string; units: number; value: number }[] = [];
  let pending: string[] = [];
  let inTable = false;
  for (const l of lines) {
    if (/SUPPORT\(S\) EN UNIT/i.test(l)) { inTable = true; pending = []; continue; }
    if (!inTable) continue;
    if (/Situation [ée]tablie|Informations r[ée]glementaires/i.test(l)) { inTable = false; pending = []; continue; }
    const m = row.exec(l);
    if (m) {
      // A lone short line just before a new name belongs to the previous row ("USD-A").
      if (rows.length && pending.length > 1 && !/\s/.test(cleanStart(pending[0]))) rows[rows.length - 1].name += ` ${cleanStart(pending.shift()!)}`;
      // "…EUROPE 3 699,67 €": the name's last number can be read into the amount. The amount
      // that matches units × unit price wins (the unit price is read loosely: OCR drops commas).
      let name = [...pending.map(cleanStart), cleanStart(m[1])].filter(Boolean).join(' ').trim();
      const units = toNum(m[4]);
      let value = toNum(m[2]);
      const price = /^\d+,\d+$/.test(m[3]) ? toNum(m[3]) : NaN;
      const groups = m[2].split(/[ .\u00a0\u202f]/);
      if (Number.isFinite(price) && groups.length > 1) {
        const shorter = toNum(groups.slice(1).join(' '));
        if (Math.abs(shorter - units * price) < Math.abs(value - units * price)) { value = shorter; name = `${name} ${groups[0]}`.trim(); }
      }
      rows.push({ name: name.replace(/(\s[A-Z]{1,2})+$/, (t) => (/\((ACC|DIST)\)$/.test(name) ? '' : t)), value, units });
      pending = [];
    } else if (!/^(Support|Valeur de|pport|compte \(UC\))/i.test(l)) pending.push(l);
  }
  if (rows.length && pending.length === 1 && !/\s/.test(cleanStart(pending[0]))) rows[rows.length - 1].name += ` ${cleanStart(pending[0])}`;
  if (!rows.length) throw new ContractStatementError('Aucun support trouvé dans le relevé.');

  // Each row gets the ISIN whose name is closest (one ISIN per row).
  const pairs: { r: number; i: number; s: number }[] = [];
  rows.forEach((r, ri) => isinList.forEach((x, ii) => pairs.push({ r: ri, i: ii, s: jaccard(words(r.name), words(x.text)) })));
  pairs.sort((a, b) => b.s - a.s);
  const isinOf = new Map<number, string>();
  const used = new Set<number>();
  for (const p of pairs) if (p.s >= 0.5 && !isinOf.has(p.r) && !used.has(p.i)) { isinOf.set(p.r, isinList[p.i].isin); used.add(p.i); }

  const value = toNum(val[1]);
  const sumLines = +rows.reduce((s, r) => s + r.value, 0).toFixed(2);
  return {
    date,
    contract: head[1].trim(),
    ...(profile ? { profile } : {}),
    paidIn: toNum(paid[1]),
    value,
    lines: rows.map((r, i) => {
      const isin = isinOf.get(i);
      const listed = isin ? isinList.find((x) => x.isin === isin)?.text : undefined;
      return { name: (listed && displayName(listed)) || r.name, ...(isin ? { isin } : {}), units: r.units, value: r.value };
    }),
    payments,
    balanced: Math.abs(sumLines - value) <= 0.02,
    sumLines,
  };
}
