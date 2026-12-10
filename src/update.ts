import { useEffect, useState } from 'react';
import { fileMirror } from '@/fileStore';

/** What /api/update says (only Noobtrack.exe has it). */
export interface UpdateInfo { current: string; latest: string | null; available: boolean; notes?: string; size?: number; error?: string }
export const APP_VERSION = __APP_VERSION__;
const CHECKED_KEY = 'noobtrack-update-checked';
const DAY = 24 * 3600 * 1000;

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
  const r = await fetch('/api/update', { method: 'POST' });
  const res = await r.json();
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
  return { ok: false, error: 'la nouvelle version ne répond pas : relance Noobtrack' };
}

/** Once a day, in Noobtrack.exe only: is there a new version? */
export function useUpdateCheck(): UpdateInfo | null {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!fileMirror) return; // the dev server has no update
      let last = 0;
      try { last = Number(localStorage.getItem(CHECKED_KEY)) || 0; } catch { /* no storage */ }
      if (Date.now() - last < DAY) return;
      checkUpdate().then((i) => {
        try { localStorage.setItem(CHECKED_KEY, String(Date.now())); } catch { /* no storage */ }
        if (i.available) setInfo(i);
      }).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(t);
  }, []);
  return info;
}
