import Unfold from '@/components/Unfold';
import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { installUpdate, useUpdateCheck, useUpdateStage } from '@/update';
import UpdateProgress from '@/components/UpdateProgress';

/** At the top of the app, at each launch while a new version is waiting: what's new, and install in one click. */
export default function UpdateBanner() {
  const info = useUpdateCheck();
  const [closed, setClosed] = useState(false);
  const stage = useUpdateStage();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (!info?.available || closed) return null;
  if (stage) return <div role="status" className="mb-4 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3"><UpdateProgress stage={stage} version={info.latest} /></div>;
  const notes = (info.notes ?? '').split('\n').map((l) => l.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-2.5 text-[13px] text-ink">
      <Download size={16} className="shrink-0 text-brand" />
      <span className="flex-1"><span className="font-semibold">Noobitracker {info.latest} est disponible.</span> {error ? `Pas installée : ${error}.` : 'Installe-la en un clic.'}</span>
      {notes.length > 0 && <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-xs font-semibold text-brand hover:underline">{open ? 'Masquer les nouveautés' : 'Voir les nouveautés'}</button>}
      <button onClick={async () => { setError(null); const r = await installUpdate(); if (!r.ok) setError(r.error ?? 'échec'); }} className="btn-primary text-xs">{error ? 'Réessayer' : 'Installer'}</button>
      <button onClick={() => setClosed(true)} aria-label="Plus tard" title="Plus tard : je te le redemande au prochain lancement" className="rounded-md p-1 text-ink-muted hover:text-ink"><X size={14} /></button>
      <Unfold open={open} className="basis-full"><ul className="list-disc space-y-1 pl-9 pr-2 text-[12.5px] text-ink">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul></Unfold>
    </div>
  );
}
