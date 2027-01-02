/**
 * Which bank a statement comes from, and the reading of a Caisse d'Epargne one ("Votre relevé de comptes").
 * There, each operation has a single signed amount at the right ("- 45,30") and its details on the lines below.
 * A statement can hold several accounts: only the current one ("COMPTE DE DEPOT") is read, and it is accepted
 * only if opening balance + operations = the closing "SOLDE CREDITEUR AU" printed by the bank.
 */
import { cleanLabel, linesOf, parseBoursoStatement, StatementError, toIso, type Statement, type StatementOp, type TextPiece } from '@/statementImport';

/** The statement comes from none of the known banks. */
export class UnknownBank extends StatementError {}

const DATE = /^\d{2}\/\d{2}\/\d{4}$/;
const SIGNED = /^([+\-−]?)(\d+),(\d{2})$/;
/** The bank prints "01 / 12 / 20 26" in several pieces. */
const BALANCE = /^SOLDE(CREDITEUR|DEBITEUR|NUL)?AU(\d{2}\/\d{2}\/\d{4})/;

/** Signed amount in cents at the right of a line, null without one. */
function amountOf(line: TextPiece[], from: number): number | null {
  const m = SIGNED.exec(line.filter((p) => p.x >= from).map((p) => p.str).join('').replace(/[\s.\u00a0\u202f]/g, ''));
  return m ? (m[1] === '' || m[1] === '+' ? 1 : -1) * Number(m[2] + m[3]) : null;
}

/** "CB EPICERIE 12 FACT 010126" → "EPICERIE", "* OFFRE X" (a fee) → "OFFRE X"; transfers and direct debits as at Boursobank. */
export function labelOf(raw: string): Pick<StatementOp, 'label' | 'kind'> {
  const s = raw.replace(/^\*\s*/, '').replace(/\s*\bFACT \d+$/, '');
  const c = cleanLabel(s.replace(/^CB\s+/, ''));
  return { label: c.label, kind: /^CB\s/.test(s) ? 'carte' : c.kind };
}

export function parseCaisseEpargne(pieces: TextPiece[]): Statement {
  const ops: StatementOp[] = [];
  /** Sum of the operations, in cents. */
  let total = 0;
  let opening = 0, closing = 0, blocks = 0;
  let from: string | undefined, to: string | undefined;
  /** Title of the account whose operations follow. */
  let account = '';
  /** Inside the operations of an account, between its two balances. */
  let open = false;
  let current: StatementOp | null = null;
  // Where the texts and the amounts start; the headings give it on each page.
  let textX = 184, amountX = 480;

  for (const page of [...new Set(pieces.map((p) => p.page))].sort((a, b) => a - b)) {
    const own = pieces.filter((p) => p.page === page);
    amountX = (own.find((p) => p.str.trim() === 'MONTANT')?.x ?? amountX + 30) - 30;
    textX = own.find((p) => /^DETAIL DES OPERATIONS/.test(p.str.trim()))?.x ?? textX;
    for (const l of linesOf(own)) {
      const text = l.map((p) => p.str).join(' ').replace(/\s+/g, ' ').trim();
      const deposit = /COMPTE DE DEPOT/.test(account);
      const balance = BALANCE.exec(text.replace(/\s/g, ''));
      if (balance) {
        const v = amountOf(l, amountX);
        if (v === null) throw new StatementError('Soldes de début ou de fin introuvables dans le relevé.');
        if (deposit) {
          if (open) { closing += v; to = toIso(balance[2]); } else { opening += v; from ??= toIso(balance[2]); blocks++; }
        }
        open = !open;
        current = null;
        continue;
      }
      if (!open) {
        if (/N° ?\d/.test(text) && !/relev/i.test(text)) account = text;
        continue;
      }
      if (!deposit) continue;
      const first = l[0];
      const body = l.filter((p) => p.x >= textX - 5 && p.x < amountX).map((p) => p.str).join(' ').replace(/\s+/g, ' ').trim();
      const cents = amountOf(l, amountX);
      if (DATE.test(first.str.trim()) && first.x < textX / 2) {
        current = null;
        if (cents === null) continue;
        current = { date: toIso(first.str), raw: body, ...labelOf(body), amount: cents / 100 };
        ops.push(current);
        total += cents;
      } else if (current && Math.abs(first.x - textX) <= 5 && !/^FRAIS BANCAIRES ET COTISATIONS/.test(body)) {
        current.detail = `${current.detail ?? ''} ${body}`.trim();
      }
    }
  }
  if (!blocks || open) throw new StatementError('Soldes de début ou de fin introuvables dans le relevé.');
  if (!ops.length) throw new StatementError('Aucune opération trouvée dans le relevé.');
  const computed = opening + total;
  return {
    bank: 'Caisse d’Epargne',
    ...(from && to ? { from, to } : {}),
    opening: opening / 100, closing: closing / 100,
    ops,
    balanced: computed === closing,
    computedClosing: computed / 100,
  };
}

/** Reads a current-account statement, whichever of the known banks printed it. */
export function parseStatement(pieces: TextPiece[]): Statement {
  const all = pieces.map((p) => p.str).join(' ').replace(/\s+/g, ' ');
  if (/MOUVEMENTS EN EUR/.test(all) && /BOURSOBANK|Boursorama/i.test(all)) return parseBoursoStatement(pieces);
  if (/DETAIL DE VOS OPERATIONS/.test(all) && /Caisse d.?Epargne|CEPA ?FRPP/i.test(all)) return parseCaisseEpargne(pieces);
  throw new UnknownBank('Ce fichier n’est pas un relevé que l’appli sait lire. Choisis le relevé PDF de ton compte courant, tel que téléchargé depuis ta banque.');
}
