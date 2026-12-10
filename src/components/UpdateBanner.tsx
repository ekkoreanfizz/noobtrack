import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { installUpdate, useUpdateCheck } from '@/update';

/** At the top of the app, once a day at most: a new version is available. */
export default function UpdateBanner() {
  const info = useUpdateCheck();
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!info?.available || closed) return null;
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-2.5 text-[13px] text-ink">
      <Download size={16} className="shrink-0 text-brand" />
      <span className="flex-1"><span className="font-semibold">Noobtrack {info.latest} est disponible.</span> {busy ? 'Installation… Noobtrack redémarre tout seul, tes données ne bougent pas.' : error ?? 'Installe-la en un clic.'}</span>
      {!busy && <button onClick={async () => { setBusy(true); const r = await installUpdate(); if (!r.ok) { setError(r.error ?? 'échec'); setBusy(false); } }} className="btn-primary text-xs">Installer</button>}
      {!busy && <button onClick={() => setClosed(true)} aria-label="Plus tard" className="rounded-md p-1 text-ink-muted hover:text-ink"><X size={14} /></button>}
    </div>
  );
}
