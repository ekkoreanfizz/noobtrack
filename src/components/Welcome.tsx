import { useRef, useState } from 'react';
import { importBackup } from '@/backup';

/** First launch: start (guided), restore a backup, or look at example data. */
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
    { icon: '→', title: 'Commencer', text: 'Je pars de zéro, l’appli me guide pas à pas.', action: onEmpty, primary: true },
    { icon: '↥', title: 'Restaurer une sauvegarde', text: 'J’ai déjà un fichier Noobtrack (.json).', action: () => fileRef.current?.click(), primary: false },
    { icon: '◎', title: 'Voir un exemple', text: 'Un patrimoine fictif pour découvrir, effaçable en 1 clic.', action: onDemo, primary: false },
  ];

  return (
    <div className="grid min-h-[calc(100vh/var(--ui-zoom,1))] place-items-center bg-bg-base px-4 py-10">
      <div className="w-full max-w-[720px]">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8" /></svg>
          </div>
          <span className="font-display text-[22px] font-semibold text-ink">Noobtrack</span>
        </div>
        <h1 className="font-display mt-7 text-[28px] sm:text-[34px] font-semibold leading-tight tracking-tight text-ink">Tout ton patrimoine, au même endroit.</h1>
        <p className="mt-1.5 text-[15px] text-ink-muted">Épargne, placements, immobilier, budget et impôts. Tes données restent dans ce navigateur : aucun compte à créer, rien n’est envoyé.</p>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {choices.map((c) => (
            <button key={c.title} onClick={c.action}
              className={`rounded-xl border p-[18px] text-left transition ${c.primary ? 'border-brand bg-brand text-white hover:opacity-95' : 'border-line bg-bg-card text-ink hover:border-line-strong'}`}>
              <div className="text-xl" aria-hidden="true">{c.icon}</div>
              <div className="mt-2 text-[15px] font-semibold">{c.title}</div>
              <div className="mt-1 text-[13px] opacity-85">{c.text}</div>
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier de sauvegarde" onChange={(e) => restore(e.target.files?.[0])} />
        {error && <p className="mt-4 text-sm text-accent-red">{error}</p>}
        <p className="mt-5 text-[12.5px] text-ink-muted">Pense à sauvegarder de temps en temps : si tu effaces les données du navigateur, elles disparaissent. L’appli te le rappellera.</p>
      </div>
    </div>
  );
}
