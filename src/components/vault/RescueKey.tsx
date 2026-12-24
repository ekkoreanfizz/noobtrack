import { useState } from 'react';

/** The recovery key, shown once: copy it or print it, then say it is kept. */
export default function RescueKey({ value, onKept, action }: { value: string; onKept: () => void; action: string }) {
  const [kept, setKept] = useState(false), [copied, setCopied] = useState(false);
  const save = () => {
    const url = URL.createObjectURL(new Blob([`Clé de secours de Noobitracker\r\n\r\n${value}\r\n\r\nElle ouvre l’appli si tu oublies ton mot de passe.\r\nGarde-la ailleurs que sur ce PC : imprimée, ou dans un gestionnaire de mots de passe.\r\n`], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'Noobitracker-cle-de-secours.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div>
      <div className="num select-all rounded-xl border-[1.5px] border-dashed border-line-strong bg-bg-hover/60 px-4 py-4 text-center font-mono text-[17px] font-semibold leading-relaxed tracking-wide text-ink" data-testid="cle">{value.slice(0, 19)}<br />{value.slice(20)}</div>
      <div className="mt-3 flex justify-center gap-5 text-[13px] font-semibold text-brand">
        <button type="button" className="hover:underline" onClick={() => { void navigator.clipboard.writeText(value).then(() => setCopied(true)); }}>{copied ? 'Copiée' : 'Copier'}</button>
        <button type="button" className="hover:underline" onClick={save}>Enregistrer dans un fichier</button>
      </div>
      <p className="mt-4 text-[13px] text-ink-muted">Garde-la ailleurs que sur ce PC, par exemple sur papier. <strong className="text-ink">Sans ton mot de passe ni cette clé, personne ne peut rouvrir tes données.</strong></p>
      <label className="mt-4 flex items-start gap-2.5 text-[13.5px] text-ink"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />Je l’ai notée ailleurs</label>
      <button type="button" disabled={!kept} onClick={onKept} className="btn-primary mt-4 w-full justify-center rounded-full py-3 text-[14px] disabled:opacity-40">{action}</button>
    </div>
  );
}
