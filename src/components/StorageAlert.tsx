import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { exportBackup } from '@/backup';
import { STORAGE_FULL_EVENT, storageFull } from '@/useLocalStorage';

/** The browser refused to save (storage full): the last changes would be lost at the next launch. */
export default function StorageAlert() {
  const [full, setFull] = useState(storageFull);
  useEffect(() => {
    const on = () => setFull(storageFull);
    window.addEventListener(STORAGE_FULL_EVENT, on);
    return () => window.removeEventListener(STORAGE_FULL_EVENT, on);
  }, []);
  if (!full) return null;
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent-red/40 bg-accent-red/10 px-4 py-2.5 text-[13px] text-ink">
      <AlertTriangle size={16} className="shrink-0 text-accent-red" />
      <span className="flex-1"><span className="font-semibold">Tes dernières modifications ne sont pas enregistrées.</span> La mémoire du navigateur est pleine : fais une sauvegarde tout de suite pour ne rien perdre.</span>
      <button onClick={exportBackup} className="btn-primary text-xs">Sauvegarder maintenant</button>
    </div>
  );
}
