import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { exportBackup } from '@/backup';
import { FILE_MIRROR_EVENT, fileMirror } from '@/fileStore';
import { STORAGE_FULL_EVENT, storageFull } from '@/store';

/** The browser (storage full) or the « donnees » folder refused to save: the last changes could be lost. */
export default function StorageAlert() {
  const [full, setFull] = useState(storageFull), [folder, setFolder] = useState(!!fileMirror?.failing);
  useEffect(() => {
    const on = () => { setFull(storageFull); setFolder(!!fileMirror?.failing); };
    window.addEventListener(STORAGE_FULL_EVENT, on); window.addEventListener(FILE_MIRROR_EVENT, on);
    return () => { window.removeEventListener(STORAGE_FULL_EVENT, on); window.removeEventListener(FILE_MIRROR_EVENT, on); };
  }, []);
  if (!full && !folder) return null;
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent-red/40 bg-accent-red/10 px-4 py-2.5 text-[13px] text-ink">
      <AlertTriangle size={16} className="shrink-0 text-accent-red" />
      <span className="flex-1"><span className="font-semibold">Tes dernières modifications ne sont pas enregistrées.</span> {full ? 'La mémoire du navigateur est pleine : fais une sauvegarde tout de suite pour ne rien perdre.' : 'L’appli n’arrive plus à écrire dans son dossier « donnees ». Elle réessaie toute seule ; en attendant, fais une sauvegarde.'}</span>
      <button onClick={exportBackup} className="btn-primary text-xs">Sauvegarder maintenant</button>
    </div>
  );
}
