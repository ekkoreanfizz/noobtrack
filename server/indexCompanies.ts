import { readXlsx, type Cell } from '../src/import/xlsxRead';

/**
 * The activities (GICS industries) behind a broad index, added up from State Street's daily list of the companies of its SPDR fund.
 *   POST /api/indice-activites { id } → { asOf, sectors: { sector: { industry: % of the index } } } (names in English, translated by the app)
 * Their terms forbid copying the figures: nothing of theirs is kept in this repository, and the lists are never sent, only the totals.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack/1.0';
const KEEP = 12 * 3600 * 1000;
const FILE = (fund: string) => `https://www.ssga.com/library-content/products/fund-data/etfs/emea/holdings-daily-emea-en-${fund}.xlsx`;

/** Files checked on 2 January 2027. « usa »: the American companies of the World index. */
const FILES: Record<string, { fund: string; country?: string }> = {
  world: { fund: 'sppw-gy' }, usa: { fund: 'sppw-gy', country: 'United States' }, acwi: { fund: 'spyy-gy' }, 'acwi-imi': { fund: 'spyi-gy' },
  'world-small': { fund: 'zprs-gy' }, sp500: { fund: 'spyl-gy' }, europe: { fund: 'ero-fp' }, emu: { fund: 'zpre-gy' }, japan: { fund: 'zpdj-gy' }, em: { fund: 'spym-gy' },
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export interface IndexActivities { asOf: string; sectors: Record<string, Record<string, number>> }

/** Adds up the companies of a file by sector then industry, in % of the companies kept. Null when the file isn't the one expected. */
export function parseCompanies(rows: Cell[][], country?: string): IndexActivities | null {
  const h = rows.findIndex((r) => r.includes('Percent of Fund') && r.includes('Industry Classification'));
  const d = rows.slice(0, Math.max(h, 0)).find((r) => /as of/i.test(String(r[0] ?? '')))?.slice(1).map(String).join(' ').match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  const month = d ? MONTHS.indexOf(d[2].toLowerCase()) + 1 : 0;
  if (h < 0 || !d || !month) return null;
  const col = (n: string) => rows[h].indexOf(n), w = col('Percent of Fund'), s = col('Sector Classification'), i = col('Industry Classification'), c = col('Trade Country Name');
  const sectors: IndexActivities['sectors'] = {};
  let all = 0, sum = 0;
  for (const r of rows.slice(h + 1)) {
    const pct = Number(r[w]), sector = String(r[s] ?? '').trim(), industry = String(r[i] ?? '').trim();
    if (!(pct > 0)) continue;
    all += pct;
    if (!sector || sector === 'Unassigned' || !industry || (country && r[c] !== country)) continue;
    (sectors[sector] ??= {})[industry] = (sectors[sector][industry] ?? 0) + pct;
    sum += pct;
  }
  if (Math.abs(all - 100) > 2 || sum < (country ? 20 : 95)) return null;
  for (const x of Object.values(sectors)) for (const k of Object.keys(x)) x[k] = Math.round((x[k] / sum) * 1e6) / 1e4;
  return { asOf: `${d[3]}-${String(month).padStart(2, '0')}-${d[1].padStart(2, '0')}`, sectors };
}

const kept = new Map<string, { at: number; json: IndexActivities }>();
export async function handleIndexCompanies(body: unknown): Promise<{ status: number; json: unknown }> {
  const id = String((body as { id?: unknown } | null)?.id ?? '');
  if (!Object.hasOwn(FILES, id)) return { status: 400, json: { error: 'indice inconnu' } };
  const hit = kept.get(id);
  if (hit && Date.now() - hit.at < KEEP) return { status: 200, json: hit.json };
  try {
    const r = await fetch(FILE(FILES[id].fund), { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': UA } });
    const json = r.ok ? parseCompanies(await readXlsx(await r.arrayBuffer()), FILES[id].country) : null;
    if (!json) return { status: 502, json: { error: 'activités indisponibles' } };
    kept.set(id, { at: Date.now(), json });
    return { status: 200, json };
  } catch { return { status: 502, json: { error: 'activités indisponibles' } }; }
}
