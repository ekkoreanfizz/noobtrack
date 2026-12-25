import { useEffect, useState } from 'react';
import { fileMirror } from '@/fileStore';

/** What /api/update says (only Noobtrack.exe has it). */
export interface UpdateInfo { current: string; latest: string | null; available: boolean; notes?: string; size?: number; error?: string }
export const APP_VERSION = __APP_VERSION__;

export async function checkUpdate(): Promise<UpdateInfo> {
  const r = await fetch('/api/update', { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/**
 * Installs the new version: the app downloads it, checks it, swaps the .exe and restarts. The page
 * then waits for the new one to answer and reloads.
 */
export async function installUpdate(): Promise<{ ok: boolean; error?: string }> {
  let res: { ok: boolean; error?: string };
  try { res = await (await fetch('/api/update', { method: 'POST' })).json(); } catch { return { ok: false, error: 'l’appli ne répond plus. Ferme-la, rouvre-la, puis réessaie' }; }
  if (!res.ok) return res;
  const start = Date.now();
  await new Promise((w) => setTimeout(w, 2500));
  while (Date.now() - start < 60000) {
    try {
      const v = await checkUpdate();
      if (v.current !== APP_VERSION) { window.location.reload(); return { ok: true }; }
    } catch { /* restarting */ }
    await new Promise((w) => setTimeout(w, 1000));
  }
  return { ok: false, error: 'la nouvelle version ne répond pas : relance Noobitracker' };
}

/** In Noobtrack.exe only: is there a new version? Asked a few seconds after each launch, then every 3 hours. */
export function useUpdateCheck(): UpdateInfo | null {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    if (!fileMirror) return; // the dev server has no update
    const ask = () => checkUpdate().then((i) => { if (i.available) setInfo(i); }).catch(() => {});
    const first = window.setTimeout(ask, 3000);
    const again = window.setInterval(ask, 3 * 3600 * 1000);
    return () => { window.clearTimeout(first); window.clearInterval(again); };
  }, []);
  return info;
}
