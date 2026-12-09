/**
 * Euro reference rates of the European Central Bank (official, free, no key).
 * Published around 16:00 CET on every working day.
 *   POST /api/fx → { date: 'YYYY-MM-DD', rates: { USD: 1.0865, ... } }
 */
const ECB_DAILY = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

export function parseEcbXml(xml: string): { date: string; rates: Record<string, number> } | null {
  const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  if (!date) return null;
  const rates: Record<string, number> = {};
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    const v = Number(m[2]);
    if (v > 0) rates[m[1]] = v;
  }
  return rates.USD ? { date, rates } : null;
}

export async function handleFx(): Promise<{ status: number; json: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(ECB_DAILY, { signal: ctrl.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!resp.ok) return { status: 502, json: { error: `BCE : réponse ${resp.status}` } };
    const parsed = parseEcbXml(await resp.text());
    if (!parsed) return { status: 502, json: { error: 'BCE : fichier illisible' } };
    return { status: 200, json: parsed };
  } catch (e) {
    return { status: 502, json: { error: e instanceof Error ? e.message : 'réseau indisponible' } };
  } finally {
    clearTimeout(timer);
  }
}
