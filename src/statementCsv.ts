/**
 * Operations downloaded from the bank's website as a CSV file, for the days the monthly statement does not cover yet.
 * Columns found by their name. BoursoBank checked on a real file (01/01/2027), the others as several public import tools describe them:
 * - BoursoBank: "Date Opération;…;Solde;…;Solde" where the FIRST "Solde" is the amount and the last one the balance of the account at the end of
 *   the value date; before that "dateOp;…;amount;…";
 * - Caisse d'Epargne: "Date de comptabilisation;…;Debit;Credit;…"; that date is the one of the PDF statement;
 * - Fortuneo: "Date opération;Date valeur;libellé;Débit;Crédit;".
 * Most of these files hold no balance to check the reading against: a single line not understood refuses the whole file.
 */
import { cleanLabel, StatementError, toIso, type Statement, type StatementOp } from '@/statementImport';
import { labelOf } from '@/statementBanks';
import { unzipBytes } from '@/import/xlsxRead';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** UTF-8, else the Windows encoding of the files made for Excel. */
export function decodeCsv(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** The CSV inside the .zip a bank sends (BoursoBank does). */
export async function csvFromZip(buf: ArrayBuffer): Promise<string> {
  const files = Object.values(await unzipBytes(buf, (n) => /\.csv$/i.test(n) && !n.startsWith('__MACOSX')));
  if (files.length !== 1) throw new StatementError(files.length ? 'Ce fichier compressé contient plusieurs fichiers CSV. Ouvre-le, puis choisis-les un par un.' : 'Ce fichier compressé ne contient pas de fichier CSV.');
  return decodeCsv(files[0]);
}

/** Cells of a ";" file; a quoted cell can hold ";", a doubled quote or a line break. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  const t = text.replace(/^\ufeff/, '');
  const push = () => { rows[rows.length - 1].push(cell.trim()); cell = ''; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === ';') push();
    else if (c === '\n') { push(); rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  push();
  return rows.filter((r) => r.some(Boolean));
}

/** "-1 234,56", "+25,00", "-6,4" in cents; null when it is anything else. */
function centsOf(s: string): number | null {
  const m = /^([+-]?)(\d+)(?:,(\d{1,2}))?$/.exec(s.replace(/[\s\u00a0\u202f]/g, '').replace('−', '-'));
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'))) : null;
}
function dayOf(s: string): string | null {
  const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(s) ? toIso(s) : s;
  const d = new Date(`${iso}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}

interface Layout { bank: Statement['bank']; /** First column of the file. */ first: string; date: string; text: string; amount?: string; debit?: string; credit?: string; detail?: string; /** Category given by the bank, optional. */ category?: string; account?: string }
const LAYOUTS: Layout[] = [
  { bank: 'Boursobank', first: 'date operation', date: 'date operation', text: 'libelle', amount: 'solde', detail: 'categorie', category: 'categorie', account: 'libelle compte' },
  { bank: 'Boursobank', first: 'dateop', date: 'dateop', text: 'label', amount: 'amount', detail: 'category', category: 'category', account: 'accountlabel' },
  { bank: 'Caisse d’Epargne', first: 'date de comptabilisation', date: 'date de comptabilisation', text: 'libelle operation', debit: 'debit', credit: 'credit', detail: 'informations complementaires', category: 'sous categorie' },
  { bank: 'Fortuneo', first: 'date operation', date: 'date operation', text: 'libelle', debit: 'debit', credit: 'credit' },
];
/**
 * Opening and closing balances, when the file gives the balance of the account: at the end of each day it must move by that day's operations.
 * A line whose value date is another day carries the balance of that other day, so it is not used. Null when it cannot be proved.
 */
function checkBalance(lines: { date: string; valueDate: string; cents: number; balance: string }[]): { opening: number; closing: number } | null {
  let opening: number | null = null, sum = 0, proved = 0, last = 0;
  for (const d of [...new Set(lines.map((l) => l.date))].sort()) {
    const day = lines.filter((l) => l.date === d);
    sum += day.reduce((s, l) => s + l.cents, 0);
    const seen = [...new Set(day.filter((l) => l.valueDate === d).map((l) => l.balance))];
    if (!seen.length) continue;
    if (seen.length > 1 || !/^-?\d+(\.\d{1,2})?$/.test(seen[0])) return null;
    last = Math.round(Number(seen[0]) * 100);
    if (opening === null) opening = last - sum;
    else if (opening + sum === last) proved++;
    else return null;
  }
  return opening !== null && proved && opening + sum === last ? { opening: opening / 100, closing: last / 100 } : null;
}

/** A file can hold every account of the customer: savings are not a budget. */
const SAVINGS = /livret|epargne|\bldds?\b|\blep\b|\bpel\b|\bcel\b|\bpea\b|p\.e\.a|assurance/;

export function parseCsvStatement(text: string): Statement {
  const [head = [], ...rows] = csvRows(text);
  const names = head.map(plain);
  const layout = LAYOUTS.find((l) => names[0] === l.first && [l.date, l.text, l.amount, l.debit, l.credit, l.account].every((c) => !c || names.includes(c)));
  if (!layout) throw new StatementError('L’appli ne reconnaît pas ce fichier CSV. Elle lit celui des opérations du compte courant chez BoursoBank, Caisse d’Epargne et Fortuneo.');
  const col = (c?: string) => (c ? names.indexOf(c) : -1);
  const at = { date: col(layout.date), text: col(layout.text), amount: col(layout.amount), debit: col(layout.debit), credit: col(layout.credit), detail: col(layout.detail), category: col(layout.category), account: col(layout.account) };
  // BoursoBank's last column of that name; the first one is the amount.
  const balanceAt = layout.amount === 'solde' ? names.lastIndexOf('solde') : -1, valueAt = names.indexOf('date valeur'), numberAt = names.indexOf('numero compte');
  const lines: Parameters<typeof checkBalance>[0] = [], accounts = new Set<string>();
  const ops: StatementOp[] = [];
  let savings = 0;
  rows.forEach((r, i) => {
    if (at.account >= 0 && SAVINGS.test(plain(r[at.account] ?? ''))) { savings++; return; }
    const date = dayOf(r[at.date] ?? ''), raw = (r[at.text] ?? '').replace(/\s+/g, ' ');
    let cents: number | null;
    if (at.amount >= 0) cents = centsOf(r[at.amount] ?? '');
    else {
      // One of the two columns only; whatever its sign in the file, a debit is money out.
      const out = r[at.debit] ?? '', into = r[at.credit] ?? '', v = centsOf(out || into);
      cents = v === null || (out && into) ? null : out ? -Math.abs(v) : v;
    }
    if (!date || !raw || cents === null) throw new StatementError(`Ligne ${i + 2} du fichier illisible : rien n’a été importé, pour ne pas en oublier.`);
    const detail = at.detail >= 0 ? r[at.detail] : '', bankCategory = at.category >= 0 ? r[at.category] : '';
    lines.push({ date, valueDate: dayOf(r[valueAt] ?? '') ?? '', cents, balance: r[balanceAt] ?? '' });
    accounts.add(r[numberAt] ?? '');
    ops.push({ date, raw, ...(layout.bank === 'Caisse d’Epargne' ? labelOf(raw) : cleanLabel(raw)), ...(detail ? { detail } : {}), ...(bankCategory ? { bankCategory } : {}), amount: cents / 100 });
  });
  if (!ops.length) throw new StatementError(savings ? 'Ce fichier ne contient que des comptes d’épargne. Ici, importe celui de ton compte courant.' : 'Aucune opération trouvée dans le fichier.');
  // Oldest first, as on a statement.
  const days = ops.map((o) => o.date).sort();
  if (ops[0].date > ops[ops.length - 1].date) ops.reverse();
  const checked = balanceAt > at.amount && accounts.size === 1 ? checkBalance(lines) : null;
  return { bank: layout.bank, file: 'csv', from: days[0], to: days[days.length - 1], opening: checked?.opening ?? 0, closing: checked?.closing ?? 0, ops, balanced: checked ? true : null, computedClosing: checked?.closing ?? 0, ...(savings ? { savings } : {}) };
}
