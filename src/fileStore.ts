import { appSnapshot, MAIN_STATE_KEY, writeSnapshot } from '@/backup';

/**
 * Noobtrack.exe keeps a copy of all the data in the "donnees" folder next to it
 * (GET/PUT /api/donnees). Here, in the browser:
 * - if this browser has nothing yet but the folder has data, they are put back;
 * - then every change is copied to the folder (a few seconds later).
 * With `npm run dev` there is no such folder: nothing happens.
 */
export const FILE_MIRROR_EVENT = 'noobtrack:file-mirror';
export let fileMirror: { folder: string; savedAt: number | null } | null = null;

export async function startFileMirror(): Promise<'restored' | 'on' | 'off'> {
  let body: { data: Record<string, unknown> | null; folder: string };
  try {
    const resp = await fetch('/api/donnees', { cache: 'no-store' });
    if (!resp.ok || !(resp.headers.get('content-type') ?? '').includes('json')) return 'off';
    body = await resp.json();
  } catch {
    return 'off';
  }
  fileMirror = { folder: body.folder, savedAt: null };
  const local = localStorage.getItem(MAIN_STATE_KEY);
  if (!local && body.data && Object.keys(body.data).length && writeSnapshot(body.data) > 0) return 'restored';

  let last = '';
  const push = async () => {
    const snap = JSON.stringify(appSnapshot());
    if (snap === last) return;
    try {
      const r = await fetch('/api/donnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: `{"data":${snap}}`, keepalive: snap.length < 60000 });
      if (r.ok) {
        last = snap;
        fileMirror = { folder: body.folder, savedAt: Date.now() };
        window.dispatchEvent(new Event(FILE_MIRROR_EVENT));
      }
    } catch { /* server stopped: the next change tries again */ }
  };
  void push();
  window.setInterval(() => void push(), 3000);
  window.addEventListener('pagehide', () => void push());
  // Noobtrack.exe stops by itself a few minutes after the last window closes: tell it we are here.
  const alive = () => { fetch('/api/alive', { cache: 'no-store' }).catch(() => {}); };
  alive();
  window.setInterval(alive, 20_000);
  return 'on';
}
