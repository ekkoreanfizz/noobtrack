/**
 * Official rates published in the user's GitHub repository (public, no personal
 * data). Fetched server-side so the app works the same in dev and preview.
 */
const BASE = 'https://raw.githubusercontent.com/ekkoreanfizz/noobtrack-taux/main/';
const ALLOWED = /^(taux\.json|ttf-\d{4}\.json)$/;

export async function handleRates(body: unknown): Promise<{ status: number; json: unknown }> {
  const file = (body as { file?: string } | null)?.file ?? 'taux.json';
  if (!ALLOWED.test(file)) return { status: 400, json: { error: 'fichier inconnu' } };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(BASE + file + `?t=${Date.now()}`, { signal: ctrl.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!resp.ok) return { status: 502, json: { error: `GitHub a répondu ${resp.status}` } };
    return { status: 200, json: await resp.json() };
  } catch (e) {
    return { status: 502, json: { error: e instanceof Error ? e.message : 'réseau indisponible' } };
  } finally {
    clearTimeout(timer);
  }
}
