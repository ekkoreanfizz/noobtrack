import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { fileMirror } from '@/fileStore';
import { APP_VERSION, checkUpdate, installUpdate, useUpdateStage, type UpdateInfo } from '@/update';
import UpdateCode from '@/components/UpdateCode';
import UpdateProgress from '@/components/UpdateProgress';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const card = `${DASH_FRAME} px-6 py-4`;

/** Réglages: the version, and installing a new one with its code. */
export default function UpdateCard() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const stage = useUpdateStage();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  const check = async () => {
    setBusy(true); setError(null);
    try { const i = await checkUpdate(); setInfo(i); if (i.error) setError(`Impossible de vérifier : ${i.error}`); } catch { setError('Impossible de vérifier (connexion internet ?).'); }
    setBusy(false);
  };
  const install = async () => {
    setError(null);
    const r = await installUpdate(code);
    if (!r.ok) setError(r.error ?? 'la mise à jour a échoué');
  };
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Version et mise à jour</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Noobitracker {APP_VERSION}{info && !info.available && !info.error ? ' · c’est la dernière version' : ''}</p>
        </div>
        {fileMirror ? (
          info?.available ? (
            !asking && !stage && <button onClick={() => setAsking(true)} className="btn-primary flex items-center gap-2"><Download size={15} />Installer la {info.latest}</button>
          ) : (
            <button onClick={check} disabled={busy || !!stage} className="btn-ghost flex items-center gap-2"><RefreshCw size={15} className={busy ? 'animate-spin' : ''} />Vérifier</button>
          )
        ) : <span className="text-xs text-ink-muted">Mise à jour depuis Noobtrack.exe seulement</span>}
      </div>
      {info?.available && info.notes && <p className="mt-2 whitespace-pre-line text-[13px] text-ink">{info.notes}</p>}
      {stage && info?.available && <div className="mt-3"><UpdateProgress stage={stage} version={info.latest} /></div>}
      {asking && !stage && info?.available && <div className="mt-3"><UpdateCode version={info.latest} code={code} onCode={setCode} error={error} onInstall={install} /></div>}
      {error && !asking && <p className="mt-2 text-[13px] text-accent-red">{error}</p>}
    </section>
  );
}
