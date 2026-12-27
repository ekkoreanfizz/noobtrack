import { isOpen } from '@/closeAccount';
import { useEffect, useRef, useState } from 'react';
import { Check, FileText, AlertTriangle } from 'lucide-react';
import type { AppState, BrokerEnvelope } from '@/types';
import { eur, fr } from '@/format';
import { Modal } from '@/components/ui';
import { parseContractStatement, ContractStatementError, type ContractStatement } from '@/contractStatement';
import { applyContractStatement } from '@/contractApply';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const PROFILES: Record<string, string> = { prudent: 'Prudent', equilibre: 'Équilibré', dynamique: 'Dynamique' };

/**
 * OCR of a scanned statement, in the browser: each page drawn by pdf.js, read by tesseract.js
 * with its French data (served by the app itself: works offline). Loaded only when used.
 */
async function ocrPdf(file: File, onPage: (n: number, total: number) => void): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const { createWorker, PSM } = await import('tesseract.js');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const base = new URL('ocr/', document.baseURI).href;
  const worker = await createWorker('fra', 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: base, gzip: true, workerBlobURL: false });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  const pages: string[][] = [];
  const total = Math.min(doc.numPages, 10);
  try {
    for (let p = 1; p <= total; p++) {
      onPage(p, total);
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 200 / 72 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const { data } = await worker.recognize(canvas);
      pages.push(data.text.split('\n'));
    }
  } finally {
    await worker.terminate();
  }
  return pages;
}

export default function ContractImport({ open, onClose, state, set, envelopeId, first, onDone }: {
  open: boolean;
  onClose: () => void;
  state: AppState;
  set: (fn: (p: AppState) => AppState) => void;
  /** Account to update; chosen in the form when not given. */
  envelopeId?: string;
  /** Statement read straight away (found in the « releves » folder). */
  first?: File;
  onDone?: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [st, setSt] = useState<ContractStatement | null>(null);
  const candidates = state.brokerEnvelopes.filter((e) => isOpen(e) && (e.kind === 'PER' || e.kind === 'Assurance Vie'));
  const [target, setTarget] = useState<string>(envelopeId ?? candidates[0]?.id ?? '');
  const env: BrokerEnvelope | undefined = state.brokerEnvelopes.find((e) => e.id === (envelopeId ?? target));

  const reset = () => { setSt(null); setError(null); setProgress(null); if (fileRef.current) fileRef.current.value = ''; };
  const close = () => { reset(); onClose(); };

  const load = async (file?: File) => {
    if (!file) return;
    reset();
    try {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new ContractStatementError('Choisis le relevé au format PDF.');
      setProgress('Préparation de la lecture…');
      const pages = await ocrPdf(file, (n, t) => setProgress(`Lecture de la page ${n} sur ${t}…`));
      setSt(parseContractStatement(pages));
    } catch (e) {
      setError(e instanceof ContractStatementError ? e.message : 'Impossible de lire ce relevé. Est-ce bien un relevé de situation en PDF ?');
    } finally {
      setProgress(null);
    }
  };

  useEffect(() => { if (open && first) void load(first); }, [open, first]); // eslint-disable-line react-hooks/exhaustive-deps

  const latest = env?.statements?.[env.statements.length - 1];
  const older = !!(st && latest && st.date < latest.date);
  const typedLines = !!env && !env.statements?.length && state.brokerOrders.some((o) => o.envelopeId === env.id && o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
  const gain = st ? st.value - st.paidIn : 0;

  return (
    <Modal side open={open} onClose={close} title="Importer un relevé de situation" maxWidth="max-w-2xl">
      <div className="flex flex-col gap-3.5">
        {!envelopeId && (
          <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Compte à mettre à jour</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="input-base w-full">
              {candidates.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.kind}</option>)}
            </select></label>
        )}
        {!st && (
          <>
            <p className="text-[13px] text-ink-muted">Relevé trimestriel de ton assurance vie ou PER, en PDF (testé avec les relevés Oradéa Vie / BoursoBank). Il est lu sur ton ordinateur : rien n’est envoyé. Compte une dizaine de secondes.</p>
            <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-8 text-center hover:bg-bg-hover ${progress ? 'opacity-70' : ''}`}>
              <FileText className="h-6 w-6 text-ink-muted" />
              <span className="text-sm font-semibold text-ink">{progress ?? 'Choisir le relevé PDF'}</span>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Relevé de situation PDF" disabled={!!progress || !env} onChange={(e) => void load(e.target.files?.[0])} />
            </label>
          </>
        )}
        {error && <p className="flex items-start gap-2 rounded-lg bg-accent-red/10 px-3 py-2.5 text-sm text-accent-red"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {st && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Contrat {st.contract} · situation au {dateFr(st.date)}</span>
              {st.balanced
                ? <span className="num flex items-center gap-1.5 rounded-md bg-gain/10 px-2.5 py-1 text-[13px] text-gain"><Check className="h-4 w-4" />{st.lines.length} supports, somme = {eur(st.value)} (valeur imprimée)</span>
                : <span className="num rounded-md bg-accent-red/10 px-2.5 py-1 text-[13px] text-accent-red">Lecture incertaine : les supports font {eur(st.sumLines)} au lieu de {eur(st.value)}. Import refusé.</span>}
            </div>
            {st.profile && <p className="text-xs text-ink-muted">Gestion lue sur le relevé : pilotée {PROFILES[st.profile] ?? st.profile}.</p>}
            <div className="num grid grid-cols-3 gap-3">
              <div><div className="text-xs text-ink-muted">Total versé</div><div className="text-[17px] font-semibold text-ink">{eur(st.paidIn)}</div></div>
              <div><div className="text-xs text-ink-muted">Valeur</div><div className="text-[17px] font-semibold text-ink">{eur(st.value)}</div></div>
              <div><div className="text-xs text-ink-muted">Plus-value</div><div className={`text-[17px] font-semibold ${gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain >= 0 ? '+' : '−'}{eur(Math.abs(gain))}</div>
                {st.paidIn > 0 && <div className="text-xs text-ink-muted">{gain >= 0 ? '+' : '−'}{fr(Math.abs(gain / st.paidIn) * 100, 1)} % sur le versé</div>}</div>
            </div>
            <div className="max-h-[calc(38vh/var(--ui-zoom,1))] overflow-y-auto rounded-lg border border-line">
              <table className="num w-full text-[12.5px]">
                <thead className="text-ink-muted"><tr><th className="px-2.5 py-1.5 text-left font-normal">Support</th><th className="text-right font-normal">UC</th><th className="text-right font-normal">Valeur UC</th><th className="px-2.5 text-right font-normal">Valeur</th></tr></thead>
                <tbody>
                  {st.lines.map((l, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="max-w-[280px] px-2.5 py-1.5"><div className="truncate text-ink" title={l.name}>{l.name}</div><div className="text-[11px] text-ink-muted">{l.isin ?? 'ISIN non lu'}</div></td>
                      <td className="text-right text-ink">{fr(l.units, 3)}</td>
                      <td className="text-right text-ink-muted">{eur(l.value / l.units)}</td>
                      <td className="whitespace-nowrap px-2.5 text-right text-ink">{eur(l.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {st.payments.length > 0 && <p className="text-xs text-ink-muted">Versements de la période : {st.payments.map((v) => `${eur(v.amount)} le ${dateFr(v.date)}`).join(', ')}.</p>}
            {older && <p className="text-xs text-ink-muted">Ce relevé est plus ancien que le dernier importé ({dateFr(latest!.date)}) : il est ajouté à l’historique, les lignes actuelles ne changent pas.</p>}
            {typedLines && <p className="rounded-lg bg-warn-bg px-3 py-2 text-xs text-ink">Les lignes saisies à la main sur {env!.name} seront remplacées par celles du relevé. Ensuite, chaque nouveau relevé met le compte à jour (arbitrages compris).</p>}
            <div className="win-foot justify-end">
              <button onClick={reset} className="btn-ghost">Autre fichier</button>
              <button disabled={!st.balanced || !env} onClick={() => { set((p) => applyContractStatement(p, env!.id, st)); onDone?.(); close(); }} className="btn-primary disabled:opacity-40">
                {older ? 'Ajouter à l’historique' : `Mettre à jour ${env?.name ?? 'le compte'}`}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
