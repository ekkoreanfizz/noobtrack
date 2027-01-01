import Unfold from '@/components/Unfold';
import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { installUpdate, useUpdateCheck, useUpdateStage } from '@/update';
import UpdateCode from '@/components/UpdateCode';
import UpdateProgress from '@/components/UpdateProgress';

/** At the top of the app, at each launch while a new version is waiting: what's new, and install with the version's code. */
export default function UpdateBanner() {
  const info = useUpdateCheck();
  const [closed, setClosed] = useState(false);
  const stage = useUpdateStage();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  if (!info?.available || closed) return null;
  if (stage) return <div role="status" className="mb-4 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3"><UpdateProgress stage={stage} version={info.latest} /></div>;
  const notes = (info.notes ?? '').split('\n').map((l) => l.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-2 text-[13px] text-ink">
      <Download size={16} className="shrink-0 text-brand" />
      <span className="flex-1 font-medium">Noobitracker {info.latest} est disponible.</span>
      {notes.length > 0 && <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-xs font-medium text-brand hover:underline">{open ? 'Masquer les nouveautés' : 'Voir les nouveautés'}</button>}
      {!asking && <button onClick={() => setAsking(true)} className="btn-primary text-xs">Installer</button>}
      <button onClick={() => setClosed(true)} aria-label="Plus tard" title="Plus tard : je te le redemande au prochain lancement" className="rounded-md p-1 text-ink-muted hover:text-ink"><X size={14} /></button>
      {asking && <UpdateCode version={info.latest} code={code} onCode={setCode} error={error} onInstall={async () => { setError(null); const r = await installUpdate(code); if (!r.ok) setError(r.error ?? 'échec'); }} />}
      <Unfold open={open} className="basis-full"><ul className="list-disc space-y-1 pl-9 pr-2 text-[12.5px] text-ink">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul></Unfold>
    </div>
  );
}
