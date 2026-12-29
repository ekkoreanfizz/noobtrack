import { indexFromName } from '@/indexFunds';
import { exposureOf, presetForName, INDEX_PRESETS } from '@/exposure';
import { fundSource, needsFetch, applyFetched } from '@/fundFetch';
import { countryName, mapWeights } from '@/fundNames';
import { ISO } from '@/continents';
import { handleIndex, parseIndexPage } from '../../server/indexFunds';
import type { AppState, Holding } from '@/types';

// Sectors and countries of the ETFs: the right index from the name, and State Street's page. Made-up figures.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const names: [string, string | undefined][] = [
  ['Amundi PEA Monde (MSCI World) UCITS ETF', 'world'], ['iShares MSCI World Swap PEA UCITS ETF', 'world'], ['AMUNDI PEA MONDE MSCI World UCI', 'world'], ['MSCI World', 'world'],
  ['Amundi Index Solutions - Amundi MSCI World Swap UCITS ETF EUR Acc', 'world'], ['iShares Core MSCI World UCITS ETF USD (Acc)', 'world'], ['Amundi MSCI World II UCITS ETF Dist', 'world'],
  ['State Street SPDR MSCI World Technology UCITS ETF', undefined], ['Xtrackers MSCI World Utilities UCITS ETF 1C', undefined], ['iShares MSCI World Consumer Staples Sector Advanced UCITS ETF', undefined],
  ['Xtrackers MSCI World Materials UCITS ETF 1C', undefined], ['MSCI WORLD GROWTH', undefined], ['iShares MSCI World SRI UCITS ETF EUR (Acc)', undefined], ['iShares MSCI World EUR Hedged UCITS ETF', undefined],
  ['iShares MSCI World Small Cap UCITS ETF', 'world-small'], ['Vanguard FTSE All-World UCITS ETF (USD) Accumulating', 'acwi'], ['iShares MSCI All Country World UCITS ETF USD (Acc)', 'acwi'], ['Amundi Prime All Country World UCITS ETF Acc', 'acwi'],
  ['SPDR MSCI ACWI IMI UCITS ETF', 'acwi-imi'], ['Amundi PEA S&P 500 UCITS ETF Acc', 'sp500'], ['S&P 500 Equal Weight UCITS ETF', undefined], ['iShares S&P 500 Information Technology Sector UCITS ETF', undefined], ['iShares Core MSCI EM IMI UCITS ETF', 'em'],
  ['Amundi PEA Emergent (MSCI Emerging) ESG Transition UCITS ETF', undefined], ['iShares Core MSCI Europe UCITS ETF EUR (Acc)', 'europe'], ['SPDR MSCI Europe Energy UCITS ETF', undefined], ['Amundi CAC 40 UCITS ETF', undefined],
];
for (const [n, id] of names) eq(`indice de « ${n} »`, indexFromName(n)?.id, id);
eq('World : fiche de secours', presetForName('Amundi MSCI World UCITS ETF')?.id, 'msci-world');
eq('World Technologie : pas la fiche du World', presetForName('SPDR MSCI World Technology UCITS ETF'), undefined);
eq('CAC 40 : fiche gardée', presetForName('Amundi CAC 40 UCITS ETF')?.id, 'cac40');
for (const p of INDEX_PRESETS) for (const k of ['sectors', 'countries'] as const) { const t = Object.values(p[k]).reduce((a, b) => a + b, 0); eq(`fiche ${p.id} ${k} : environ 100 %`, t > 99.8 && t < 101.1, true); }

const attr = (label: string, rows: [string, number][], date = '28 Dec 2026') => `<input value="${JSON.stringify({ label, asOfDate: `as of ${date}`, asOfDateSimple: date, attrArray: rows.map(([n, v]) => ({ name: { label: 'Name', value: n }, weight: { label: 'Weight', value: `${v}%`, originalValue: String(v) } })) }).replace(/&/g, '&amp;').replace(/"/g, '&#34;')}">`;
const page = attr('Fund Sector Allocation', [['Information Technology', 60], ['Communication Services', 39.9], ['Unassigned', 0.1]]) + attr('Fund Geographical Weights', [['United States', 70], ['Japan', 30]], '24 Dec 2026');
const read = parseIndexPage(page)!;
eq('page : secteurs', mapWeights(read.sectors, 'sectors'), { Technologie: 60, Communication: 39.9, 'Autres secteurs': 0.1 });
eq('page : pays', mapWeights(read.countries, 'countries'), { 'États-Unis': 70, Japon: 30 });
eq('page : la date la plus ancienne', read.asOf, '2026-12-24');
eq('page sans pays : refusée', parseIndexPage(attr('Fund Sector Allocation', [['Energy', 100]])), null);
eq('total loin de 100 % : refusé', parseIndexPage(page.replace('70%', '40%')), null);
eq('justETF : matériaux', mapWeights({ 'Matériaux non énergétiques': 7 }, 'sectors'), { Matériaux: 7 });

for (const c of ['Israel', 'New Zealand', 'Kuwait', 'Qatar', 'Chile', 'Hungary', 'Turkey', 'Peru', 'Philippines', 'Czech Republic', 'Colombia', 'Egypt', 'South Korea', 'United Arab Emirates']) eq(`pays ${c} : en français et sur la carte`, !!ISO[countryName(c)], true);
const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const line = (x: Partial<Holding>): Holding => ({ id: 'x', ticker: 'X', name: 'Vanguard FTSE All-World UCITS ETF', isin: 'IE00BK5BQT80', sectors: [], type: 'ETF', qty: 1, pru: 1, price: 1, dividend: 0, ...x });
const old = { fetchedAt: day(5), sectors: { Technologie: 35, 'Autres secteurs': 65 }, countries: { 'États-Unis': 60 } };
eq('déjà lu sur justETF : relu sur l’indice', needsFetch(line({ fetched: old })), true);
const fresh = { fetchedAt: day(2), asOf: day(3), index: 'acwi', sectors: { Technologie: 60, Communication: 40 }, countries: { Japon: 100 } };
eq('indice lu avant-hier : gardé', needsFetch(line({ fetched: fresh })), false);
eq('indice lu il y a 9 jours : relu', needsFetch(line({ fetched: { ...fresh, fetchedAt: day(9) } })), true);
eq('source : indice', fundSource(line({ fetched: fresh })), 'indice');
const world = line({ name: 'Amundi PEA Monde (MSCI World) UCITS ETF', isin: 'FR001400U5Q4' });
eq('World pas encore lu : fiche de secours', [fundSource(world), +exposureOf(world).sectors.Technologie.toFixed(1), needsFetch(world)], ['fiche', 27.8, true]);
eq('World lu : l’indice passe avant la fiche', exposureOf({ ...world, fetched: { ...fresh, index: 'world' } }).sectors.Technologie, 60);
eq('chiffres d’un autre indice : ignorés', fundSource({ ...world, fetched: fresh }), 'fiche');
eq('collé : passe avant l’indice', exposureOf(line({ fetched: fresh, exposure: { sectors: { Finance: 100 }, countries: { France: 100 }, source: 'Collé à la main' } })).sectors.Finance, 100);
const chosen = { presetId: 'msci-world', source: 'Fiche MSCI World', sectors: { Technologie: 10, Finance: 90 }, countries: { Japon: 100 } };
eq('indice choisi autrefois : chiffres à jour', +exposureOf(line({ exposure: chosen })).sectors.Technologie.toFixed(1), 27.8);
eq('indice choisi puis modifié : gardé', exposureOf(line({ exposure: { ...chosen, source: 'Fiche MSCI World (modifié)' } })).sectors.Technologie, 10);
eq('frais seuls : la répartition reste', applyFetched({ holdings: [line({ fetched: fresh })] } as unknown as AppState, 'IE00BK5BQT80', { fetchedAt: day(0), ter: 0.2 }, false).holdings[0].fetched, fresh);

let calls = 0;
globalThis.fetch = (async () => { calls++; return new Response(page); }) as typeof fetch;
(async () => {
  eq('indice inconnu', (await handleIndex({ id: 'toString' })).status, 400);
  await handleIndex({ id: 'world' }); await handleIndex({ id: 'world' });
  eq('page lue une seule fois', calls, 1);
  globalThis.fetch = (async () => new Response('entretien', { status: 503 })) as typeof fetch;
  eq('page en panne', (await handleIndex({ id: 'em' })).status, 502);
  console.log(`v51 : ${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
})();
