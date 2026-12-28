import { said } from '../src/said';
import { mergeReports, parseReport, type YearFigures } from './companyFacts';

/**
 * Figures of a listed European company from its official annual reports (Fiche › Entreprise).
 *   POST /api/entreprise { isin } → { lei, name, currency, years: YearFigures[], reports: [{ end, url }] }
 * The ISIN gives the company’s LEI (GLEIF, free, no key: lei-records?filter[isin]=…), the LEI its ESEF reports
 * on filings.xbrl.org (free, no key), each read in xBRL-JSON. Both answers were checked on Air Liquide
 * (FR0000120073 → 969500MMPQVHK671GT54, reports 2021 to 2024). ESEF exists since the 2020 reports: about 5 years.
 */
const UA = 'Noobtrack (appli de suivi de patrimoine)';
const XBRL = 'https://filings.xbrl.org';
const MAX_REPORTS = 7;
const cache = new Map<string, { at: number; json: unknown }>();

async function getJson(url: string, ms = 20000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'application/json, application/vnd.api+json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

interface Filing { attributes?: { period_end?: string; json_url?: string | null; viewer_url?: string | null; error_count?: number; date_added?: string } }

export async function handleCompany(body: unknown): Promise<{ status: number; json: unknown }> {
  const isin = String((body as { isin?: unknown } | null)?.isin ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return { status: 400, json: { error: 'ISIN invalide' } };
  const hit = cache.get(isin);
  if (hit && Date.now() - hit.at < 12 * 3600e3) return { status: 200, json: hit.json };
  try {
    const g = await getJson(`https://api.gleif.org/api/v1/lei-records?filter%5Bisin%5D=${isin}`) as { data?: { id: string; attributes?: { entity?: { legalName?: { name?: string } } } }[] };
    const rec = g.data?.[0];
    if (!rec) return { status: 200, json: { lei: null, reason: 'Aucune entreprise trouvée pour cet ISIN (registre GLEIF).' } };
    const lei = rec.id, name = rec.attributes?.entity?.legalName?.name ?? null;
    const fl = await getJson(`${XBRL}/api/entities/${lei}/filings?page%5Bsize%5D=50`) as { data?: Filing[] };
    // One report per year end (the latest added wins), newest first.
    const byEnd = new Map<string, Filing>();
    for (const f of fl.data ?? []) {
      const a = f.attributes; if (!a?.json_url || !a.period_end) continue;
      const prev = byEnd.get(a.period_end)?.attributes;
      if (!prev || (a.date_added ?? '') > (prev.date_added ?? '')) byEnd.set(a.period_end, f);
    }
    const chosen = [...byEnd.entries()].sort((x, y) => y[0].localeCompare(x[0])).slice(0, MAX_REPORTS);
    if (!chosen.length) return { status: 200, json: { lei, name, reason: 'Aucun rapport annuel au format européen (ESEF) trouvé sur filings.xbrl.org.' } };
    let failed = 0;
    const parsed = await Promise.all(chosen.map(async ([, f]) => {
      const url = `${XBRL}${f.attributes!.json_url}`;
      const viewer = f.attributes!.viewer_url ? `${XBRL}${f.attributes!.viewer_url}` : url;
      let read: unknown;
      try { read = await getJson(url, 30000); } catch (e) { if (!/^HTTP 4/.test(e instanceof Error ? e.message : '')) failed++; return null; }
      try { return { url: viewer, ...parseReport(read) }; } catch { return null; }
    }));
    const ok = parsed.filter((p): p is NonNullable<typeof p> => !!p && p.years.length > 0);
    // Oldest report first, so each later one replaces the figures it restates.
    const ordered = [...ok].sort((a, b) => (a.years.at(-1)!.end).localeCompare(b.years.at(-1)!.end));
    const years: YearFigures[] = mergeReports(ordered.map((p) => p.years));
    // No answer is not « no figures »: never kept as such.
    if (failed && !years.length) throw new Error('timeout');
    const json = {
      lei, name, currency: ordered.at(-1)?.currency ?? null, years,
      reports: ordered.map((p) => ({ end: p.years.at(-1)!.end, url: p.url })),
      ...(years.length ? {} : { reason: 'Les rapports trouvés ne contiennent pas les chiffres attendus.' }),
      ...(failed ? { partial: true } : {}),
    };
    if (!failed) cache.set(isin, { at: Date.now(), json });
    return { status: 200, json };
  } catch (e) {
    return { status: 502, json: { error: said(e) } };
  }
}
