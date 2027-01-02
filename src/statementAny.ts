/**
 * Reads the PDF statement of a bank the app does not know: dated lines, amounts and balances are found from the page itself.
 * Every way of reading the amounts is tried (a debit and a credit column, or signed amounts), and the result is kept only if
 * a printed opening balance + the operations = a printed closing balance, to the cent. Otherwise null: nothing is guessed.
 */
import { linesOf, StatementError, type Statement, type StatementOp, type TextPiece } from '@/statementImport';
import { labelOf } from '@/statementBanks';

const AMOUNT = /^([+\-−–]?)\s*(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+),(\d{2})\s*([+\-−–]?)\s*(?:€|EUR)?$/;
const MONTHS = ['JAN', 'FE', 'MAR', 'AV', 'MAI', 'JUIN', 'JUIL', 'AO', 'SEP', 'OCT', 'NOV', 'DEC'];
const SAVINGS = /LIVRET|\bLDDS?\b|\bP\.?E\.?[AL]\b|\bCEL\b|COMPTE D.{0,2}EPARGNE|PLAN D.{0,2}EPARGNE/;
const CURRENT = /COMPTE (DE |EN )?(COURANT|CHEQUES?|DEPOTS?|BANCAIRE)|COMPTE DE (CHEQUES?|DEPOTS?)/;
/** A dated line is a balance only when its text begins with it: « REMBOURSEMENT SOLDE DE TOUT COMPTE » is an operation. */
const BALANCE = /^(ANCIEN|NOUVEAU|VOTRE|DERNIER|LE) SOLDE\b|^SOLDE\b(?! DE (TOUT COMPTE|TOUTE?|CREDIT|PRET))/;
/** Operations printed apart from the account: a savings account, or the detail of a card paid once a month. */
const APART = /\bCARTE\b|DIFFERE/;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toUpperCase().trim();

interface Day { d: number; m: number; y?: number; length: number }
/** "05/11/2026", "05.11", "5 nov." or "5 novembre 2026" at the start of a text. */
function dayAt(s: string): Day | null {
  const n = /^(\d{1,2}) ?[/.-] ?(\d{1,2})(?: ?[/.-] ?(\d{4}|\d{2}))?(?![\d,])/.exec(s);
  const w = n ? null : /^(\d{1,2})(?:er)? (\p{L}{3,9})\.?(?: (\d{4}))?(?![\p{L}\d])/u.exec(s);
  const hit = n ?? w;
  if (!hit) return null;
  const d = Number(hit[1]), m = n ? Number(n[2]) : MONTHS.findIndex((x) => plain(hit[2]).startsWith(x)) + 1;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { d, m, ...(hit[3] ? { y: Number(hit[3]) + (hit[3].length === 2 ? 2000 : 0) } : {}), length: hit[0].length };
}
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** Last date with its year printed in a text. */
function fullDate(s: string): string | undefined {
  let out: string | undefined;
  for (const m of s.matchAll(/(?<![\d/.])\d{1,2}(?:er)?(?= ?[/.-] ?\d| \p{L})/gu)) { const k = dayAt(s.slice(m.index)); if (k?.y) out = iso(k.y, k.m, k.d); }
  return out;
}

/** Middle between the right edges of "Débit" and "Crédit", and which one is on the right. */
interface Columns { mid: number; creditRight: boolean }
interface Cell { x: number; x1: number; s: string }
interface Row { page: number; x: number; day: Day | null; amounts: { x1: number; cents: number }[]; words: string; text: string; balance: boolean }

/** Glues the pieces that touch each other: a bank may print one number in several pieces. */
function cellsOf(line: TextPiece[], gap: number): Cell[] {
  const out: Cell[] = [];
  for (const p of line) {
    const last = out[out.length - 1];
    if (last && p.x - last.x1 <= gap) { last.s += (p.x - last.x1 > 1 ? ' ' : '') + p.str; last.x1 = Math.max(last.x1, p.x1); } else out.push({ x: p.x, x1: p.x1, s: p.str });
  }
  return out.map((c) => ({ ...c, s: c.s.replace(/\s+/g, ' ').trim() }));
}

function rowsOf(lines: { page: number; line: TextPiece[] }[], gap: number) {
  const rows: Row[] = [];
  /** The columns of each page; a page without headings keeps the previous ones. */
  const split = new Map<number, Columns>();
  let last: Columns | undefined;
  for (const { page, line } of lines) {
    const cells = cellsOf(line, gap);
    const head = (re: RegExp) => cells.find((c) => re.test(plain(c.s)));
    const debit = head(/^DEBITS?\b/), credit = head(/^CREDITS?\b/);
    if (debit && credit && debit !== credit) last = { mid: (debit.x1 + credit.x1) / 2, creditRight: credit.x1 > debit.x1 };
    if (last !== undefined) split.set(page, last);
    const day = cells[0].x < 130 ? dayAt(cells[0].s) : null;
    const amounts: Row['amounts'] = [], words: string[] = [];
    cells.forEach((c, i) => {
      const m = AMOUNT.exec(c.s);
      if (m) { amounts.push({ x1: c.x1, cents: (/[-−–]/.test(m[1] + m[4]) ? -1 : 1) * Number(m[2].replace(/\D/g, '') + m[3]) }); return; }
      let s = c.s;
      // The date, and the value date beside it or stuck to it.
      if (day) for (let k = i === 0 ? dayAt(s) : null, n = 0; k && n < 2; n++) { s = s.slice(k.length).trim(); k = dayAt(s); }
      if (day && i > 0 && dayAt(s)?.length === s.length) return;
      if (s) words.push(s);
    });
    const text = cells.map((c) => c.s).join(' ');
    rows.push({ page, x: cells[0].x, day, amounts, words: words.join(' '), text, balance: day ? BALANCE.test(plain(words.join(' '))) : /\bSOLDE\b/.test(plain(text)) });
  }
  return { rows, split };
}

/** Year of an operation printed without it: the one that puts it before the end of the statement. */
function dateOf(day: Day, end: string): string {
  if (day.y) return iso(day.y, day.m, day.d);
  const y = Number(end.slice(0, 4)), same = iso(y, day.m, day.d);
  // A few banks print on the next statement an operation dated just after the end of this one.
  return Date.parse(same) - Date.parse(end) > 31 * 86_400_000 ? iso(y - 1, day.m, day.d) : same;
}

export function readAnyStatement(pieces: TextPiece[]): Statement | null {
  const lines = [...new Set(pieces.map((p) => p.page))].sort((a, b) => a - b).flatMap((page) => linesOf(pieces.filter((p) => p.page === page)).map((line) => ({ page, line })));
  let best: { ops: { row: Row; cents: number; at: number }[]; rows: Row[]; a: number; b: number; opening: number; closing: number } | null = null;
  let savings = false;
  for (const gap of [1.5, 4, 8, 0.3]) {
    const { rows, split } = rowsOf(lines, gap);
    // Kind of the part each line belongs to, from the last title above it.
    let apart = false;
    const aside = rows.map((r) => {
      const t = r.day || (r.amounts.length && !r.balance) ? '' : plain(r.text);
      if (CURRENT.test(t)) apart = false; else if (SAVINGS.test(t) || APART.test(t)) apart = true;
      return apart;
    });
    const balances = rows.flatMap((r, i) => (r.balance && r.amounts.length ? [i] : []));
    for (const columns of [true, false]) {
      const value = (r: Row): number | null => {
        const a = columns ? r.amounts[0] : r.amounts[r.amounts.length - 1];
        const cols = split.get(r.page);
        if (columns && !cols) return null;
        const t = r.balance ? plain(r.text) : '';
        if (/DEBITEUR/.test(t)) return -Math.abs(a.cents);
        if (/CREDITEUR/.test(t)) return Math.abs(a.cents);
        return columns ? ((a.x1 > cols!.mid) === cols!.creditRight ? 1 : -1) * Math.abs(a.cents) : a.cents;
      };
      // Balances printed in a summary can be far from the columns: then their own sign counts.
      const sides = (r: Row) => [...new Set([value(r), r.amounts[r.amounts.length - 1].cents])].filter((v) => v !== null);
      for (let i = 0; i < balances.length; i++) for (let j = i + 1; j < balances.length; j++) {
        const a = balances[i], b = balances[j];
        for (const [from, to, before] of [[a + 1, b, i ? balances[i - 1] + 1 : 0], [0, rows.length, 0]]) {
          // An operation of the account left outside: the two balances found are not those of the whole statement.
          if (rows.some((r, k) => (k < from || k >= to) && r.day && r.amounts.length && !r.balance && !aside[k])) continue;
          const title = plain(rows.slice(before, a + 1).filter((r) => r.balance || (!r.day && !r.amounts.length)).map((r) => r.text).join(' '));
          const ops = rows.slice(from, to).flatMap((row, k) => (row.day && row.amounts.length && from + k !== a && from + k !== b ? [{ row, cents: value(row), at: from + k }] : []));
          for (const kept of ops.some((o) => o.row.balance) ? [ops.filter((o) => !o.row.balance), ops] : [ops]) {
            if (!kept.length || (best && kept.length <= best.ops.length) || kept.some((o) => o.cents === null)) continue;
            const sum = kept.reduce((s, o) => s + o.cents!, 0);
            for (const opening of sides(rows[a])) for (const closing of sides(rows[b])) {
              if (opening + sum !== closing) continue;
              // A savings account has the same table: its transfers and interest are not a budget.
              if (SAVINGS.test(title) && !CURRENT.test(title)) { savings = true; continue; }
              best = { ops: kept as { row: Row; cents: number; at: number }[], rows, a, b, opening, closing };
            }
          }
        }
      }
    }
  }
  if (!best) {
    if (savings) throw new StatementError('C’est le relevé d’un livret ou d’un plan d’épargne. Ici, importe seulement celui de ton compte courant.');
    return null;
  }
  const { rows, a, b, opening, closing } = best;
  // Without any year printed, the dates would be a guess.
  const end = fullDate(rows[b].text) ?? rows.map((r) => fullDate(r.text)).filter((d): d is string => !!d && d <= new Date().toISOString().slice(0, 10)).sort().pop();
  if (!end && best.ops.some((o) => !o.row.day!.y)) return null;
  const ops = best.ops.map(({ row, cents, at }): StatementOp => {
    const raw = row.words || 'Opération sans nom';
    const detail: string[] = [];
    for (let k = at + 1; k < rows.length && rows[k].page === row.page && !rows[k].day && !rows[k].amounts.length && rows[k].x > row.x + 20 && detail.length < 4; k++) detail.push(rows[k].text);
    return { date: dateOf(row.day!, end ?? ''), raw, ...(detail.length ? { detail: detail.join(' ') } : {}), ...labelOfAny(raw), amount: cents / 100 };
  });
  const days = ops.map((o) => o.date).sort();
  if (days.some((d) => Number.isNaN(Date.parse(d)))) return null;
  return { bank: '', from: fullDate(rows[a].text) ?? days[0], to: fullDate(rows[b].text) ?? days[days.length - 1], opening: opening / 100, closing: closing / 100, ops, balanced: true, computedClosing: closing / 100 };
}

/** Same kinds as for the known banks, with the words written in full: "PRELEVEMENT SEPA EDF", "ACHAT CB SNCF 05.11". */
export function labelOfAny(raw: string): Pick<StatementOp, 'label' | 'kind'> {
  const s = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/^(PAIEMENT|ACHAT|FACTURE)( PAR)? (CB|CARTE)\b/, 'CB').replace(/^CARTE (?!\d{2}\/\d{2} )/, 'CB ')
    .replace(/^(PRELEVEMENT|PRLVT?)( EUROPEEN)?( SEPA)?( DE)? /, 'PRLV ')
    .replace(/^(VIREMENT|VIRT?)( (SEPA|INSTANTANE|INST|PERMANENT|RECU|EMIS|EN VOTRE FAVEUR|DE|A|VERS))* /, 'VIR ');
  const { label, kind } = labelOf(s);
  return { label: label.replace(/^(DU )?\d{2}[./]\d{2}([./]\d{2,4})? /, '').replace(/ (DU |LE )?\d{2}[./]\d{2}([./]\d{2,4})?$/, '') || label, kind };
}
