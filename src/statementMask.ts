/**
 * The layout of a statement the app cannot read, without what it says: kept headings, letters replaced by X, digits by 0.
 * It is shown to the user, who decides to send it (server/bankModel.ts). Read one back with scripts/lire-modele.mjs.
 */
import type { TextPiece } from '@/statementImport';

/** Words kept as printed, without accents: they say where the columns and the balances are, and name nobody. */
const KEEP = new Set(('DATE DATES VALEUR OPERATION OPERATIONS LIBELLE NATURE DETAIL DEBIT CREDIT MONTANT SOLDE ANCIEN NOUVEAU PRECEDENT INITIAL FINAL CREDITEUR DEBITEUR TOTAL '
  + 'MOUVEMENTS RELEVE COMPTE COURANT CHEQUES EUR EUROS AU DU DE').split(' '));
/** The form refuses long answers: 16 000 characters passed on 02/01/2027, 47 000 did not. */
const MAX = 15_000;

export const maskText = (s: string) => s
  .replace(/[\p{L}\p{M}]+/gu, (w) => (KEEP.has(w.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()) ? w : 'X'.repeat(w.length)))
  .replace(/\p{N}/gu, '0');

/** Worth sending only if it looks like a statement. */
export const looksLikeStatement = (pieces: TextPiece[]) => {
  const all = pieces.map((p) => p.str).join(' ');
  return /\bsoldes?\b/i.test(all) && /\d,\d{2}(?!\d)/.test(all);
};

async function pack(text: string): Promise<string> {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}

export interface Model { pieces: TextPiece[]; packed: string }

/** As many pages as the form accepts, from the first one. `pieces` is exactly what `packed` holds. */
export async function makeModel(pieces: TextPiece[]): Promise<Model | null> {
  const masked = pieces.map((p) => ({ page: p.page, str: maskText(p.str), x: Math.round(p.x), x1: Math.round(p.x1), y: Math.round(p.y) }));
  for (let last = Math.max(0, ...masked.map((p) => p.page)); last > 0; last--) {
    const kept = masked.filter((p) => p.page <= last);
    const packed = await pack(kept.map((p) => [p.page, p.x, p.x1, p.y, p.str].join('|')).join('\n'));
    if (packed.length <= MAX) return { pieces: kept, packed };
  }
  return null;
}
