import { useRef, useState } from 'react';
import { FilePlus2, Upload, Eye, LineChart } from 'lucide-react';
import { importBackup } from '@/backup';

/** First launch: start empty, restore a backup, or look at example data. */
export default function Welcome({ onEmpty, onDemo }: { onEmpty: () => void; onDemo: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      await importBackup(file);
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de la restauration.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const choices = [
    { icon: FilePlus2, title: 'Commencer vide', text: 'Aucune donnée : tu ajoutes tes comptes, ton PEA et ton budget.', action: onEmpty, primary: true },
    { icon: Upload, title: 'Restaurer une sauvegarde', text: 'Reprendre un fichier exporté depuis Réglages.', action: () => fileRef.current?.click(), primary: false },
    { icon: Eye, title: 'Voir un exemple', text: 'Des données fictives pour découvrir l’appli, effaçables en un clic.', action: onDemo, primary: false },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg-base px-4 py-10">
      <div className="w-full max-w-3xl">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-glow border border-brand/30">
            <LineChart className="h-5 w-5 text-brand" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ink">Bienvenue dans Noobtrack</h1>
            <p className="text-sm text-ink-muted">Tes données restent sur cet ordinateur, dans ce navigateur.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {choices.map((c) => (
            <button
              key={c.title}
              onClick={c.action}
              className={`card flex flex-col items-start gap-3 p-5 text-left transition hover:border-brand/50 ${c.primary ? 'border-brand/40' : ''}`}
            >
              <c.icon className="h-5 w-5 text-brand" />
              <span className="text-base font-semibold text-ink">{c.title}</span>
              <span className="text-sm text-ink-muted">{c.text}</span>
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => restore(e.target.files?.[0])} />
        {error && <p className="mt-4 text-sm text-accent-red">{error}</p>}
      </div>
    </div>
  );
}
