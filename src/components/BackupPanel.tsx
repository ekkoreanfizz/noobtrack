import { useRef, useState } from 'react';
import { Download, Upload, Trash2, ShieldAlert } from 'lucide-react';
import { Panel } from '@/components/ui';
import { exportBackup, importBackup, clearAllLocalData } from '@/backup';
import { plural } from '@/format';

export default function BackupPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    if (!window.confirm('Restaurer cette sauvegarde ? Les données actuelles de ce navigateur seront remplacées.')) return;
    try {
      const n = await importBackup(file);
      setMsg({ ok: true, text: `${plural(n, 'élément restauré', 'éléments restaurés')}. Rechargement…` });
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Échec de la restauration.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onClear = () => {
    if (!window.confirm('Effacer toutes les données de l’appli dans ce navigateur ? Exporte une sauvegarde avant : cette action est définitive.')) return;
    clearAllLocalData();
    window.location.reload();
  };

  return (
    <Panel
      title="Sauvegarde des données"
      subtitle="Tes données sont stockées uniquement dans ce navigateur"
      bodyClass="p-5"
    >
      <div className="flex items-start gap-2 rounded-lg bg-bg-hover p-3 text-xs text-ink-faint mb-4">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <p>
          Vider les données du navigateur, changer de navigateur ou d’ordinateur efface tout ce qui n’a pas été exporté.
          Exporte une sauvegarde régulièrement et garde le fichier en lieu sûr.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={exportBackup} className="btn-primary text-sm">
          <Download className="h-4 w-4" />
          Exporter une sauvegarde
        </button>
        <button onClick={() => fileRef.current?.click()} className="btn-outline text-sm">
          <Upload className="h-4 w-4" />
          Restaurer une sauvegarde
        </button>
        <button onClick={onClear} className="btn-ghost text-sm hover:text-accent-red">
          <Trash2 className="h-4 w-4" />
          Tout effacer
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => onImport(e.target.files?.[0])}
        />
      </div>
      {msg && (
        <p className={`mt-3 text-xs ${msg.ok ? 'text-brand' : 'text-accent-red'}`}>{msg.text}</p>
      )}
    </Panel>
  );
}
