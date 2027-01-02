/**
 * Reading a Boursobank current-account statement (PDF "Extrait de votre compte").
 * Works on the text pieces of the PDF with their position, as pdf.js gives them:
 * each operation line starts with its date at the left; its amount sits under the
 * "Débit" or "Crédit" header. The statement is accepted only if
 * opening balance + credits − debits = the "Nouveau solde" printed by the bank.
 */

export interface TextPiece { page: number; str: string; x: number; x1: number; y: number }

export interface StatementOp {
  /** Operation date, AAAA-MM-JJ. */
  date: string;
  /** Text of the operation as printed (first line). */
  raw: string;
  /** The lines printed under it (reason of a transfer…). Read to propose a category, not kept. */
  detail?: string;
  /** Category given by the bank in its CSV file. */
  bankCategory?: string;
  /** Merchant or payee, cleaned ("CARTE 17/11/26 CARREFOUR ULIS CB*0938" → "CARREFOUR ULIS"). */
  label: string;
  kind: 'carte' | 'avoir' | 'virement' | 'prelevement' | 'autre';
  /** Signed: negative = money out. */
  amount: number;
}

export interface Statement {
  /** 'Boursobank', 'Caisse d’Epargne', 'Fortuneo', or the name typed by the user; empty until then (see statementAny.ts). */
  bank: string;
  /** Operations downloaded as a CSV file; absent for a PDF statement. */
  file?: 'csv';
  /** Lines of savings accounts left aside. */
  savings?: number;
  from?: string;
  to?: string;
  opening: number;
  closing: number;
  ops: StatementOp[];
  /** Recomputed closing balance equals the printed one; null when the file gives no balance that can be checked (`opening` and `closing` then mean nothing). */
  balanced: boolean | null;
  computedClosing: number;
}

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const AMOUNT = /^\d{1,3}(?:[ .\u00a0\u202f]?\d{3})*,\d{2}$/;
export const toIso = (d: string) => { const m = DATE.exec(d.trim())!; return `${m[3]}-${m[2]}-${m[1]}`; };
const toNum = (s: string) => Number(s.replace(/[ .\u00a0\u202f]/g, '').replace(',', '.'));

/** Groups the pieces of one page into lines (same height, within 2 points), left to right. */
export function linesOf(pieces: TextPiece[]): TextPiece[][] {
  const sorted = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: TextPiece[][] = [];
  for (const p of sorted) {
    const line = lines.find((l) => Math.abs(l[0].y - p.y) <= 2);
    if (line) line.push(p); else lines.push([p]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x)).sort((a, b) => b[0].y - a[0].y);
}

export function cleanLabel(raw: string): { label: string; kind: StatementOp['kind'] } {
  let s = raw.replace(/\s+/g, ' ').trim();
  let kind: StatementOp['kind'] = 'autre';
  if (/^CARTE /.test(s)) { kind = 'carte'; s = s.replace(/^CARTE \d{2}\/\d{2}(\/\d{2})? /, ''); }
  else if (/^AVOIR /.test(s)) { kind = 'avoir'; s = s.replace(/^AVOIR \d{2}\/\d{2}(\/\d{2})? /, ''); }
  else if (/^VIR /.test(s)) { kind = 'virement'; s = s.replace(/^VIR (INST |SEPA |PERMANENT )?/, ''); }
  else if (/^VIREMENT /i.test(s)) kind = 'virement';
  else if (/^PRLV /.test(s)) { kind = 'prelevement'; s = s.replace(/^PRLV (SEPA )?/, ''); }
  s = s.replace(/\s*\d*\s*CB\*\d+$/, '').replace(/(\s\d+)+$/, '').trim();
  return { label: s || raw.trim(), kind };
}

export class StatementError extends Error {}

export function parseBoursoStatement(pieces: TextPiece[]): Statement {
  const all = pieces.map((p) => p.str).join(' ');
  if (!/BOURSOBANK|Boursorama/i.test(all) || !/MOUVEMENTS EN EUR/.test(all)) {
    throw new StatementError('Ce fichier ne ressemble pas à un relevé de compte Boursobank.');
  }
  // A savings account or a PEA has the same table: its transfers and interest are not a budget.
  const top = pieces.find((p) => p.page === 1 && p.str.trim() === 'Débit');
  const title = pieces.filter((p) => p.page === 1 && (!top || p.y > top.y)).map((p) => p.str).join(' ');
  if (/Compte d.{1,3}pargne/i.test(title) || /P\.E\.A\b/.test(title)) {
    throw new StatementError('C’est le relevé d’un livret ou d’un PEA. Ici, importe seulement celui de ton compte courant.');
  }
  const period = /du (\d{2}\/\d{2}\/\d{4}) au (\d{2}\/\d{2}\/\d{4})/.exec(all);
  const ops: StatementOp[] = [];
  let opening: number | undefined;
  let closing: number | undefined;

  for (const page of [...new Set(pieces.map((p) => p.page))].sort((a, b) => a - b)) {
    const lines = linesOf(pieces.filter((p) => p.page === page));
    // Columns of this page: amounts end under "Débit" or under "Crédit".
    const deb = pieces.find((p) => p.page === page && p.str.trim() === 'Débit');
    const cred = pieces.find((p) => p.page === page && p.str.trim() === 'Crédit');
    if (!deb || !cred) continue;
    const split = (deb.x1 + cred.x1) / 2;
    const signed = (p: TextPiece) => (p.x1 > split ? 1 : -1) * toNum(p.str);
    const amountOf = (l: TextPiece[]) => l.find((p) => p.x > deb.x - 40 && AMOUNT.test(p.str.trim()));
    let current: StatementOp | null = null;
    for (const l of lines) {
      const text = l.map((p) => p.str).join(' ');
      if (/SOLDE AU/.test(text)) { const a = amountOf(l); if (a) opening = signed(a); current = null; continue; }
      if (/Nouveau solde/.test(text)) {
        const label = l.find((p) => /Nouveau/.test(p.str)) ?? l[0];
        const a = pieces.find((p) => p.page === page && Math.abs(p.y - label.y) <= 3 && p.x > deb.x - 40 && AMOUNT.test(p.str.trim()));
        if (a) closing = signed(a);
        current = null;
        continue;
      }
      // Above the table: the banner of the account, which also starts with a date.
      if (l[0].y >= deb.y) continue;
      const first = l[0];
      // Printed close to each other, the date and the text come as one piece.
      const start = /^(\d{2}\/\d{2}\/\d{4})(?:\s+(.*))?$/.exec(first.str.trim());
      const words = l.filter((p) => p !== first && p.x < deb.x - 50 && !DATE.test(p.str.trim())).map((p) => p.str);
      if (start && first.x < deb.x / 4) {
        const a = amountOf(l);
        if (!a) { current = null; continue; }
        let raw = [start[2] ?? '', ...words].join(' ').replace(/\s+/g, ' ').trim();
        // The value date can be stuck to the text too.
        if (!l.some((p) => p !== first && DATE.test(p.str.trim()))) raw = raw.replace(/\s+\d{2}\/\d{2}\/\d{4}$/, '');
        const { label, kind } = cleanLabel(raw);
        current = { date: toIso(start[1]), raw, label, kind, amount: signed(a) };
        ops.push(current);
      } else if (current) {
        const more = [first.x < deb.x - 50 ? first.str : '', ...words].join(' ').trim();
        if (more) current.detail = `${current.detail ?? ''} ${more}`.trim();
      }
    }
  }
  if (opening === undefined || closing === undefined) throw new StatementError('Soldes de début ou de fin introuvables dans le relevé.');
  if (!ops.length) throw new StatementError('Aucune opération trouvée dans le relevé.');
  const computedClosing = +(opening + ops.reduce((s, o) => s + o.amount, 0)).toFixed(2);
  return {
    bank: 'Boursobank',
    ...(period ? { from: toIso(period[1]), to: toIso(period[2]) } : {}),
    opening, closing, ops,
    balanced: Math.abs(computedClosing - closing) < 0.005,
    computedClosing,
  };
}

/* ── Categories proposed from the merchant's name (the user's own choices win) ── */

export const TRANSFER = 'Virement (exclu)';
export const INCOME = 'Revenu';
/** Money given back (a friend, a shop): taken off the expenses, never an income. */
export const REFUND = 'Remboursement';
export const UNSORTED = 'À classer';

const RULES: [RegExp, string][] = [
  [/URSSAF/, 'Cotisations'],
  [/DGFIP|IMPOTS?\b|TRESOR PUBLIC|FINANCES PUBLIQUES/, 'Impôts'],
  [/\bCAF\b|FRANCE TRAVAIL|POLE EMPLOI/, INCOME],
  [/CPAM|AMELI|PHARMACIE|PHARMA|DOCTOLIB|LABORATOIRE|\bLABO\b|MEDECIN|DENTISTE|OPTIC/, 'Santé'],
  [/CARREFOUR|LECLERC|AUCHAN|INTERMARCHE|LIDL|ALDI|MONOPRIX|FRANPRIX|PICARD|HYPER U|SUPER U|U EXPRESS|CASINO|NETTO|GRAND FRAIS|BIOCOOP|NATURALIA|CORA|MATCH\b/, 'Courses'],
  [/MCDO|MC DONALD|BURGER KING|\bKFC\b|SUSHI|RESTAU|PIZZA|DOMINO|UBER ?EATS|DELIVEROO|ASIE|TACOS|\bQUICK\b|STARBUCKS|BRASSERIE|BOULANGERIE|PAUL\b|COLUMBUS/, 'Restaurants'],
  [/TOTAL ?ENERGIES (STATION|RELAIS)|ESSO|SHELL|\bAVIA\b|\bBP\b|CARBU/, 'Carburant'],
  [/SNCF|RATP|NAVIGO|TRANSILIEN|\bUBER\b|BLABLACAR|PEAGE|VINCI|SANEF|APRR|PARKING|INDIGO|LIME|BOLT/, 'Transports'],
  [/\bSFR\b|ORANGE|BOUYGUES|FREE ?(MOBILE|TELECOM)|\bSOSH\b|RED BY SFR/, 'Internet et téléphone'],
  [/NETFLIX|SPOTIFY|DISNEY|CANAL\+?|DEEZER|APPLE\.COM|GOOGLE|PRIME VIDEO|YOUTUBE|CHATGPT|OPENAI/, 'Abonnements'],
  [/\bEDF\b|ENGIE|TOTALENERGIES|EKWATEUR|GAZ/, 'Énergie'],
  [/MAIF|MACIF|\bAXA\b|ALLIANZ|MATMUT|GROUPAMA|GENERALI|MMA\b/, 'Assurances'],
  [/AMAZON|AMZN|VEEPEE|FNAC|DARTY|CDISCOUNT|ALIEXPRESS|VINTED|ACTION\b/, 'Shopping'],
  [/ZALANDO|SHEIN/, 'Vêtements'],
  [/IKEA|LEROY MERLIN/, 'Maison'],
  [/DECATHLON|BASIC FIT|FITNESS|NEONESS|ON AIR/, 'Sport'],
  [/GROUPON|STEAM|CINEMA|\bUGC\b|PATHE|FNAC SPECTACLES|TICKETMASTER|RIOT|PLAYSTATION|NINTENDO/, 'Loisirs'],
];

/** The bank's own categories (without accents) that clearly match one of the budget's; any other one stays to sort. */
const BANK_RULES: [RegExp, string][] = [
  [/mutuelle|complementaire sante/, 'Mutuelle'],
  [/^alimentation$|supermarche/, 'Courses'],
  [/restaurant/, 'Restaurants'],
  [/carburant/, 'Carburant'],
  [/peage|parking|transports? quotidien/, 'Transports'],
  [/hebergement|hotel/, 'Voyages'],
  [/pharmacie|medecin/, 'Santé'],
  [/telephonie/, 'Internet et téléphone'],
  [/vetement/, 'Vêtements'],
  [/mobilier|bricolage/, 'Maison'],
  [/electronique/, 'Shopping'],
  [/divertissement|cinema/, 'Loisirs'],
  [/^sports?\b/, 'Sport'],
  [/^loyer/, 'Loyer'],
  [/electricite/, 'Énergie'],
  [/^impots?\b/, 'Impôts'],
  [/^assurances?( (auto|habitation|moto).*)?$/, 'Assurances'],
];

/** Key under which the user's choice for a merchant is remembered. */
export const merchantKey = (label: string) => label.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function proposeCategory(op: StatementOp, learned: Record<string, string> = {}): string {
  const k = merchantKey(op.label);
  if (op.amount > 0 && learned[`${k}+`]) return learned[`${k}+`];
  // A payee known as an income can also be paid: money going out is never an income.
  if (learned[k] && !(learned[k] === INCOME && op.amount < 0)) return learned[k];
  // Without accents: in « CAFÉ », « CAF » would be read as a word of its own.
  const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const up = plain(op.label).toUpperCase();
  for (const [re, cat] of RULES) if (re.test(up)) return cat;
  if (op.kind === 'virement') return op.amount > 0 && /\bSALAIRES?\b|\bPAIE\b|\bPAYE\b|REMUNERATION/.test(`${up} ${op.raw} ${op.detail ?? ''}`.toUpperCase()) ? INCOME : TRANSFER;
  // A shop the app does not know: what the bank says. Money received is never guessed, except a refund.
  const bank = plain(op.bankCategory ?? '').toLowerCase();
  return (op.amount < 0 || op.kind === 'avoir') && BANK_RULES.find(([re]) => re.test(bank))?.[1] || UNSORTED;
}

/** Same operation already imported (same date, amount and text). */
export const opKey = (o: { date: string; amount: number; raw: string }) => `${o.date}|${o.amount.toFixed(2)}|${o.raw.replace(/\s+/g, ' ').trim().toUpperCase()}`;
