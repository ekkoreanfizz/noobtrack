/**
 * The French companies whose last accounts are out but not at Yahoo yet: their balance sheet is read by hand in the
 * official report and written in `bilans.json`, which the app reads on GitHub (« Son bilan »).
 *   npx esbuild scripts/bilans.ts --bundle --platform=node --outfile=/tmp/bilans.js && node --use-env-proxy /tmp/bilans.js [SYMBOL…]
 * Says, for each late company, the documents to open. Titles followed: `scripts/bilans-isin.json`.
 * Beware when reading: the column of the last accounts is not always the first one (Air Liquide), and units vary (K€, M€).
 */
import { readFileSync } from 'node:fs';
import { handleBalance } from '../server/balance';
import type { Sheet } from '../server/balanceSources';

const ISIN = JSON.parse(readFileSync('scripts/bilans-isin.json', 'utf8')) as Record<string, string>;
const local = readFileSync('bilans.json', 'utf8'), FILES = 'https://echanges.dila.gouv.fr/OPENDATA/AMF/';
/* The file of this folder in place of the one already published. */
const real = globalThis.fetch;
globalThis.fetch = ((u: RequestInfo | URL, i?: RequestInit) => (String(u).endsWith('/main/bilans.json') ? Promise.resolve(new Response(local)) : real(u, i))) as typeof fetch;

/** The documents of the last six months that may hold the balance sheet. */
async function documents(isin: string): Promise<string[]> {
  const from = new Date(Date.now() - 183 * 864e5).toISOString().slice(0, 10);
  const q = new URLSearchParams({ limit: '100', order_by: 'uin_dat_amf desc', where: `identificationsociete_iso_cd_isi="${isin}" and uin_dat_amf>="${from}"` });
  const j = await (await real(`https://www.info-financiere.gouv.fr/api/explore/v2.1/catalog/datasets/flux-amf-new-prod/records?${q}`)).json() as { results: Record<string, string | null>[] };
  return j.results.filter((r) => /r[ée]sultat|results|rapport|report|enregistrement|EBITDA/i.test(r.informationdeposee_inf_tit_inf ?? '')).slice(0, 6)
    .map((r) => `   ${r.uin_dat_amf?.slice(0, 10)} ${r.informationdeposee_inf_tit_inf?.slice(0, 70)}\n      ${FILES}${r.url_de_recuperation?.split('INFOFI/').at(-1)}`);
}

void (async () => {
  const asked = process.argv.slice(2), all = asked.length ? asked : Object.keys(ISIN), late: string[] = [], failed: string[] = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let s = all.shift(); s; s = all.shift()) {
      const { json } = await handleBalance({ symbol: s, isin: ISIN[s] });
      if (json.error) failed.push(`${s} (${json.error})`);
      if (json.none === 'attente') late.push(s);
      if (asked.length && json.sheet) console.log(s, json.sheet.source, json.sheet.end, JSON.stringify(json.values));
    }
  }));
  for (const s of late.sort()) console.log(`${s}\n${(await documents(ISIN[s])).join('\n') || '   rien au registre'}`);
  const kept = (JSON.parse(local) as { bilans: Record<string, Sheet> }).bilans;
  console.log(`\n${late.length} en attente, ${failed.length} non lus${failed.length ? ` : ${failed.join(', ')}` : ''}, ${Object.keys(kept).length} dans bilans.json`);
})();
