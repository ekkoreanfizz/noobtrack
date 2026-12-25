import { FIRST } from '@/format';
import { useEffect, useState } from 'react';
import Frame from '@/components/vault/Frame';
import { goodCopies, takeBack, type GoodCopy } from '@/vault/session';

const main = 'btn-primary mt-5 w-full justify-center rounded-full py-3 text-[14px] disabled:opacity-40';
const when = (at: number) => (at ? new Date(at).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(...FIRST) : 'date inconnue');

/** The data file cannot be read: says so, and offers the good copies, the latest first. Nothing changes before the click. */
export default function DamagedScreen() {
  const [copies, setCopies] = useState<GoodCopy[] | null>(null), [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { goodCopies().then(setCopies, () => setError('Les copies n’ont pas pu être lues. Ferme l’appli, rouvre-la, puis réessaie.')); }, []);
  const go = async () => {
    setBusy(true); setError('');
    try { await takeBack(copies![pick] ?? null); } catch { setError('La copie n’a pas pu être remise. Le fichier abîmé est toujours là. Réessaie.'); setBusy(false); }
  };
  const none = copies?.length === 0;
  return (
    <Frame wide title="Ton fichier de données est abîmé" sub={none ? 'Aucune copie lisible n’a été trouvée sur ce PC.' : 'L’appli garde des copies : choisis celle à reprendre.'}>
      {none && <p className="text-[13.5px] text-ink">Tu peux repartir de zéro, puis restaurer une sauvegarde si tu en as une, sur une clé USB par exemple.</p>}
      {!!copies?.length && (
        <div role="radiogroup" aria-label="Copie à reprendre" className="max-h-[320px] space-y-2 overflow-y-auto">
          {copies.map((c, i) => (
            <label key={c.name ?? 'navigateur'} className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 ${pick === i ? 'border-brand bg-bg-hover' : 'border-line hover:bg-bg-hover'}`}>
              <input type="radio" name="copie" checked={pick === i} onChange={() => setPick(i)} className="accent-[rgb(var(--brand))]" />
              <span className="flex-1 text-[14px] font-semibold text-ink">{when(c.at)}</span>
              {i === 0 && <span className="text-[12.5px] text-ink-muted">la plus récente</span>}
            </label>
          ))}
        </div>
      )}
      {!!copies?.length && <p className="mt-3 text-[13px] text-ink-muted">Ce que tu as noté après cette date sera à ressaisir.</p>}
      {error && <p role="alert" className="mt-3 text-[13px] text-accent-red">{error}</p>}
      {copies && <button type="button" disabled={busy} onClick={() => void go()} className={main}>{none ? 'Repartir de zéro' : 'Reprendre cette copie'}</button>}
      <p className="mt-4 text-center text-[12.5px] text-ink-muted">Le fichier abîmé n’est pas supprimé : il est mis de côté dans « donnees › copies ».</p>
    </Frame>
  );
}

/** Windows does not let the file be opened: another program holds it, most often for a moment. */
export function BlockedScreen() {
  return (
    <Frame title="Tes données ne s’ouvrent pas" sub="Un autre programme utilise peut-être le fichier : antivirus, OneDrive, sauvegarde…">
      <p className="text-center text-[13.5px] text-ink">Attends quelques secondes, puis réessaie. Rien n’a été changé.</p>
      <button type="button" onClick={() => window.location.reload()} className={main}>Réessayer</button>
    </Frame>
  );
}
