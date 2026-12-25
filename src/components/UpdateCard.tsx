import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { fileMirror } from '@/fileStore';
import { APP_VERSION, checkUpdate, installUpdate, type UpdateInfo } from '@/update';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

const card = `${DASH_FRAME} px-5 py-4`;

/** Réglages: the version, and installing a new one in one click. */
export default function UpdateCard() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [busy, setBusy] = useState<'check' | 'install' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const check = async () => {
    setBusy('check'); setError(null);
    try { const i = await checkUpdate(); setInfo(i); if (i.error) setError(`Impossible de vérifier : ${i.error}`); } catch { setError('Impossible de vérifier (connexion internet ?).'); }
    setBusy(null);
  };
  const install = async () => {
    setBusy('install'); setError(null);
    const r = await installUpdate();
    if (!r.ok) { setError(`Pas installée : ${r.error ?? 'la mise à jour a échoué'}.`); setBusy(null); }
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
            <button onClick={install} disabled={busy !== null} className="btn-primary flex items-center gap-1.5 disabled:opacity-50"><Download size={15} />{busy === 'install' ? 'Installation…' : error ? 'Réessayer' : `Installer la ${info.latest}`}</button>
          ) : (
            <button onClick={check} disabled={busy !== null} className="btn-ghost flex items-center gap-1.5"><RefreshCw size={15} className={busy === 'check' ? 'animate-spin' : ''} />Vérifier</button>
          )
        ) : <span className="text-xs text-ink-muted">Mise à jour depuis Noobtrack.exe seulement</span>}
      </div>
      {info?.available && info.notes && <p className="mt-2 whitespace-pre-line text-[13px] text-ink">{info.notes}</p>}
      {busy === 'install' && <p className="mt-2 text-[13px] text-ink-muted">Téléchargement et vérification de la nouvelle version, puis Noobitracker redémarre tout seul. Tes données ne bougent pas.</p>}
      {error && <p className="mt-2 text-[13px] text-accent-red">{error}</p>}
    </section>
  );
}
