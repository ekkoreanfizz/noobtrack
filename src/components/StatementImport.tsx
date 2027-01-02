import { useMemo, useRef, useState } from 'react';
import { Check, FileText, AlertTriangle } from 'lucide-react';
import type { AppState, RealOp } from '@/types';
import { eur, uid } from '@/format';
import { Modal } from '@/components/ui';
import { getFixedCategories, getVariableCategories } from '@/defaults';
import {
  INCOME, TRANSFER, UNSORTED, merchantKey, opKey, proposeCategory, StatementError,
  type Statement, type TextPiece,
} from '@/statementImport';
import { parseStatement } from '@/statementBanks';
import { csvFromZip, decodeCsv, parseCsvStatement } from '@/statementCsv';
import { findKnown, type Known } from '@/statementKnown';
import { settleOwn } from '@/ownTransfers';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** Every category an operation can go to: the budget's, then income, transfer, to sort. */
export function opCategories(state: AppState): string[] {
  const list = [...getVariableCategories(state.customVariableCategories), ...getFixedCategories(state.customFixedCategories)]
    .map((c) => c.replace(/^Autre (Fixe|Variable)$/, 'Autre'));
  return [...new Set(list), INCOME, TRANSFER, UNSORTED];
}

/** Text pieces of a PDF with their position (pdf.js, loaded only when a statement is imported). */
async function readPdf(file: File): Promise<TextPiece[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pieces: TextPiece[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    for (const it of tc.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      pieces.push({ page: p, str: it.str, x: it.transform[4], x1: it.transform[4] + it.width, y: it.transform[5] });
    }
  }
  return pieces;
}

interface Row { op: Statement['ops'][number]; category: string; proposed: string; dup: Known }

export default function StatementImport({ open, onClose, onSaved, state, set }: {
  open: boolean;
  onClose: () => void;
  /** The month (AAAA-MM) that holds most of the operations just added. */
  onSaved?: (ym: string) => void;
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [st, setSt] = useState<Statement | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const cats = useMemo(() => opCategories(state), [state]);

  const reset = () => { setSt(null); setRows([]); setError(null); setBusy(false); if (fileRef.current) fileRef.current.value = ''; };
  const close = () => { reset(); onClose(); };

  const load = async (file?: File) => {
    if (!file) return;
    reset();
    setBusy(true);
    try {
      const csv = /\.csv$/i.test(file.name), zip = /\.zip$/i.test(file.name);
      if (!csv && !zip && !/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new StatementError('Choisis un relevé PDF ou un fichier CSV, tel que téléchargé depuis ta banque.');
      const parsed = zip ? parseCsvStatement(await csvFromZip(await file.arrayBuffer())) : csv ? parseCsvStatement(decodeCsv(new Uint8Array(await file.arrayBuffer()))) : parseStatement(await readPdf(file));
      const known = findKnown(parsed, state.realOps ?? []);
      setSt(parsed);
      setRows(parsed.ops.map((op, i) => { const proposed = proposeCategory(op, state.merchantRules); return { op, proposed, category: proposed, dup: known[i] }; }));
    } catch (e) {
      setError(e instanceof StatementError ? e.message
        : (e as Error)?.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe. Ouvre-le, enregistre une copie sans mot de passe, puis choisis cette copie.'
        : 'Impossible de lire ce fichier. Est-ce bien un relevé PDF ou un fichier CSV de ta banque ?');
    } finally {
      setBusy(false);
    }
  };

  const fresh = rows.filter((r) => !r.dup);
  const save = () => {
    if (!st || st.balanced === false || !fresh.length) return;
    const ops: RealOp[] = fresh.map((r) => ({ id: uid(), date: r.op.date, label: r.op.label, raw: r.op.raw, amount: r.op.amount, category: r.category, key: opKey(r.op), bank: st.bank, ...(st.file ? { file: st.file } : {}) }));
    // Remember the user's corrections for the next statement.
    const learned: Record<string, string> = {};
    for (const r of fresh) if (r.category !== r.proposed) learned[merchantKey(r.op.label)] = r.category;
    set((p) => ({ ...p, realOps: settleOwn([...(p.realOps ?? []), ...ops]), merchantRules: { ...(p.merchantRules ?? {}), ...learned } }));
    const count = new Map<string, number>();
    for (const o of ops) count.set(o.date.slice(0, 7), (count.get(o.date.slice(0, 7)) ?? 0) + 1);
    onSaved?.([...count].sort((a, b) => b[1] - a[1])[0][0]);
    close();
  };

  const out = fresh.filter((r) => r.op.amount < 0).reduce((s, r) => s - r.op.amount, 0);
  const inn = fresh.filter((r) => r.op.amount > 0).reduce((s, r) => s + r.op.amount, 0);

  return (
    <Modal side open={open} onClose={close} title="Importer un relevé" maxWidth="max-w-2xl">
      <div className="flex flex-col gap-4">
        {!st && (
          <>
            <p className="text-[13px] text-ink-muted"><b className="font-medium text-ink">Chaque mois, le relevé PDF de ton compte courant suffit</b> : BoursoBank ou Caisse d’Epargne. Si tu as deux banques, importe les deux relevés, l’un après l’autre : un virement de l’une à l’autre n’est ni une dépense, ni un revenu.</p>
            <p className="text-[13px] text-ink-muted">Le fichier est lu sur ton ordinateur : rien n’est envoyé.</p>
            <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-8 text-center hover:bg-bg-hover ${busy ? 'opacity-60' : ''}`}>
              <FileText className="h-6 w-6 text-ink-muted" />
              <span className="text-sm font-medium text-ink">{busy ? 'Lecture du relevé…' : 'Choisir le relevé PDF'}</span>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf,.csv,.zip" className="sr-only" aria-label="Relevé PDF ou fichier CSV" disabled={busy} onChange={(e) => void load(e.target.files?.[0])} />
            </label>
            <p className="text-xs text-ink-muted">Pour suivre le mois en cours sans attendre le relevé, l’appli lit aussi le fichier CSV des opérations (BoursoBank, Caisse d’Epargne, Fortuneo). Ce n’est jamais obligatoire.</p>
          </>
        )}
        {error && <p className="flex items-start gap-2 rounded-lg bg-accent-red/10 px-3 py-2 text-sm text-accent-red"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {st && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">{st.file ? 'Opérations' : 'Relevé'} {st.from && st.to ? `du ${dateFr(st.from)} au ${dateFr(st.to)}` : ''} · {st.bank === 'Boursobank' ? 'BoursoBank' : st.bank}</span>
              {st.balanced === null
                ? <span className="rounded-md bg-bg-hover px-2 py-1 text-[13px] text-ink-muted" title="Ce fichier ne le permet pas. Le relevé PDF du mois, lui, permet de vérifier le solde">Solde non vérifié</span>
                : st.balanced
                ? <span className="num flex items-center gap-2 rounded-md bg-gain/10 px-2 py-1 text-[13px] text-gain"><Check className="h-4 w-4" />Solde vérifié : {eur(st.opening)} → {eur(st.closing)}</span>
                : <span className="num rounded-md bg-accent-red/10 px-2 py-1 text-[13px] text-accent-red">Le relevé ne tombe pas juste ({eur(st.computedClosing)} au lieu de {eur(st.closing)}) : import refusé</span>}
            </div>
            <p className="text-xs text-ink-muted">
              {rows.length} opérations{rows.some((r) => r.dup) ? `, dont ${rows.filter((r) => r.dup).length} déjà importée${rows.filter((r) => r.dup).length > 1 ? 's (ignorées)' : ' (ignorée)'}` : ''}.{st.savings ? ` ${st.savings} ligne${st.savings > 1 ? 's' : ''} de tes comptes d’épargne laissée${st.savings > 1 ? 's' : ''} de côté.` : ''} Catégories proposées d’après le commerçant{st.file ? ' ou ta banque' : ''} : corrige-les, l’appli s’en souviendra.
              Les virements entre tes comptes ne comptent pas comme dépenses.
            </p>
            <div className="max-h-[calc(46vh/var(--ui-zoom,1))] overflow-y-auto rounded-lg border border-line">
              <table className="num w-full text-[13px]">
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={`border-t border-line first:border-t-0 ${r.dup === 'same' ? 'opacity-45' : r.dup ? 'text-ink-muted' : ''}`}>
                      <td className="whitespace-nowrap px-2 py-1.5 text-ink-muted">{dateFr(r.op.date).slice(0, 5)}</td>
                      <td className="max-w-[220px] truncate px-1 py-1.5 text-ink" title={r.op.raw}>{r.op.label}{r.dup && <span className="ml-1 text-xs text-ink-muted">· déjà importée</span>}</td>
                      <td className="px-1 py-1">
                        {r.dup === 'alike' ? <button type="button" title="Même montant et même date, ou presque, qu’une opération déjà importée sous un autre nom" onClick={() => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, dup: null } : x)))} className="px-1.5 py-1 text-xs font-medium text-brand hover:underline">L’ajouter quand même</button> : <select aria-label={`Catégorie de ${r.op.label}`} value={r.category} disabled={!!r.dup}
                          onChange={(e) => { const category = e.target.value; setRows((rs) => rs.map((x) => (merchantKey(x.op.label) === merchantKey(r.op.label) && !x.dup ? { ...x, category } : x))); }}
                          className={`w-full max-w-[170px] rounded-md border bg-bg-input px-1.5 py-1 text-xs ${r.category === UNSORTED ? 'border-accent-amber text-ink' : 'border-line text-ink-muted'}`}>
                          {[...new Set([...cats, r.category])].map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>}
                      </td>
                      <td className={`whitespace-nowrap px-2 py-1.5 text-right ${r.op.amount > 0 ? 'text-gain' : 'text-ink'}`}>{r.op.amount > 0 ? '+' : '−'}{eur(Math.abs(r.op.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="num win-foot flex-wrap justify-between text-[13px]">
              <span className="text-ink-muted">Sorties {eur(out)} · entrées {eur(inn)}</span>
              <div className="flex gap-2">
                <button onClick={reset} className="btn-ghost">Autre fichier</button>
                <button onClick={save} disabled={st.balanced === false || !fresh.length} className="btn-primary disabled:opacity-40">
                  {fresh.length ? `Ajouter ${fresh.length} opération${fresh.length > 1 ? 's' : ''}` : 'Rien de nouveau'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
