import { handleValuation } from '../../server/valuation';
import { handleCompany } from '../../server/company';

// « Prix » and « Entreprise »: a page that drags or does not answer must not empty the tab, nor be kept as « no figures ». Made-up figures.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const Y = new Date().getUTCFullYear(), day = (y: number) => `${y}-12-31`, seen: string[] = [];
let mute: (url: string, n: number) => boolean = () => false, broken: (url: string) => boolean = () => false;
const line = (type: string, v: number) => ({ meta: { type: [type] }, [type]: [4, 3, 2, 1].map((i) => ({ asOfDate: day(Y - i), currencyCode: 'USD', reportedValue: { raw: v } })) });
function answer(url: string): unknown {
  if (url.includes('/timeseries/')) return { timeseries: { result: [line('annualNetIncomeCommonStockholders', 500), line('annualOrdinarySharesNumber', 100)] } };
  if (url.includes('/search?')) return { quotes: [{ symbol: 'ZZZ.PA', longname: 'Fictif', sector: 'Industrials' }] };
  if (url.includes('=X')) return { chart: { result: [{ timestamp: [4, 3, 2, 1].map((i) => Date.parse(`${Y - i}-12-01T00:00Z`) / 1000), meta: { regularMarketPrice: 1 }, indicators: { quote: [{ close: [1, 1, 1, 1] }] } }] } };
  if (url.includes('/chart/')) return { chart: { result: [{ meta: { currency: 'EUR' } }] } };
  if (url.includes('gleif')) return { data: [{ id: 'LEI', attributes: { entity: { legalName: { name: 'Fictif' } } } }] };
  if (url.includes('/filings?')) return { data: [{ attributes: { period_end: day(Y - 1), json_url: '/rapport.json' } }] };
  return null;
}
globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
  const url = String(input), n = seen.filter((u) => u === url).length + 1;
  seen.push(url);
  if (mute(url, n)) return new Promise<Response>((_, no) => init?.signal?.addEventListener('abort', () => no(new Error('aborted'))));
  const a = broken(url) ? null : answer(url);
  return new Response(a ? JSON.stringify(a) : '', { status: a ? 200 : 503 });
}) as typeof fetch;
type Read = { years?: unknown[]; partial?: boolean; error?: string; reason?: string };
const read = async (symbol: string) => { const r = await handleValuation({ symbol }); return { status: r.status, j: r.json as Read }; };
void (async () => {
  mute = (u, n) => u.includes('/timeseries/') && n === 1;
  const t = Date.now(), slow = await read('ZZZ.PA');
  eq('comptes qui traînent : redemandés, puis lus', [slow.status, slow.j.years?.length, slow.j.partial], [200, 4, undefined]);
  eq('sans attendre 12 s', Date.now() - t < 4000, true);
  mute = () => false; broken = (u) => u.includes('query1') && u.includes('/timeseries/');
  eq('première adresse de Yahoo en panne : la seconde répond', (await read('YYY.PA')).j.years?.length, 4);
  broken = (u) => u.includes('/search?');
  const noName = await read('XXX.PA'); eq('sans le nom : les chiffres quand même, à relire', [noName.j.years?.length, noName.j.partial], [4, true]);
  broken = () => false; eq('relu ensuite en entier', (await read('XXX.PA')).j.partial, undefined);
  broken = (u) => u.includes('=X');
  const noRate = await read('WWW.PA'); eq('taux de change sans réponse : un échec, pas « pas de taux »', [noRate.status, noRate.j.reason], [502, undefined]);
  broken = () => false; eq('taux revenu : lu', (await read('WWW.PA')).j.years?.length, 4);
  broken = (u) => u.includes('rapport.json');
  const co = await handleCompany({ isin: 'FR0000000001' }); eq('rapports sans réponse : un échec, pas « pas de chiffres »', [co.status, (co.json as Read).reason], [502, undefined]);
  console.log(`v50 : ${ok} OK, ${ko} KO`);
  process.exit(ko ? 1 : 0);
})();
