import { activityIndex, activityShares, GICS, sectorDetail, type IndexActivities } from '@/fundActivities';
import { handleIndexCompanies, parseCompanies } from '../../server/indexCompanies';
import type { Cell } from '@/import/xlsxRead';
import type { ComputedPosition } from '@/positions';
import type { Holding } from '@/types';

// Sub-sectors of the funds, from the companies of their index. Made-up figures and companies.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const near = (name: string, a: number | undefined, b: number) => eq(name, Math.round((a ?? NaN) * 100) / 100, b);

const head: Cell[][] = [['Fund Name:', 'Essai'], ['Holdings As Of:', '31-Dec-2026'], [null], ['ISIN', 'Security Name', 'Percent of Fund', 'Trade Country Name', 'Sector Classification', 'Industry Classification']];
const line = (pct: number, country: string, sector: string, industry: string): Cell[] => ['X', 'Société', pct, country, sector, industry];
const rows = [...head, line(30, 'United States', 'Information Technology', 'Software'), line(20, 'United States', 'Information Technology', 'Semiconductors & Semiconductor Equipment'), line(10, 'Japan', 'Information Technology', 'Software'),
  line(39.5, 'Japan', 'Financials', 'Banks'), line(0.5, 'Japan', 'Unassigned', 'Unassigned'), ['Marketing communication']];
const all = parseCompanies(rows)!;
eq('date du fichier', all.asOf, '2026-12-31');
near('logiciels : deux sociétés additionnées, hors liquidités', all.sectors['Information Technology'].Software, 40.2);
eq('un seul pays : ramené à 100 %', parseCompanies(rows, 'United States')!.sectors, { 'Information Technology': { Software: 60, 'Semiconductors & Semiconductor Equipment': 40 } });
eq('fichier incomplet : refusé', parseCompanies(rows.slice(0, 6)), null);
eq('autre fichier : refusé', parseCompanies([['Bonjour']]), null);

const fund = (name: string, isin?: string, more: Partial<Holding> = {}) => ({ ticker: name, name, isin, envelopeId: 'p', type: 'ETF', sectors: [], ...more }) as unknown as Holding;
eq('World : son indice', activityIndex(fund('iShares MSCI World Swap PEA UCITS ETF')), { id: 'world', estimated: false });
eq('FTSE All-World : indice proche, estimé', activityIndex(fund('Vanguard FTSE All-World UCITS ETF')), { id: 'acwi', estimated: true });
eq('USA ESG : actions américaines du World, estimé', activityIndex(fund('USA CTB', 'IE00BHZPJ908')), { id: 'usa', estimated: true });
eq('obligations : rien', activityIndex(fund('iShares USD Corp Bond ESG SRI UCITS ETF', 'IE00BH4G7D40')), undefined);
eq('CAC 40 : pas d’indice lu', activityIndex(fund('Amundi CAC 40 UCITS ETF')), undefined);
eq('action : rien', activityIndex(fund('Danone', undefined, { type: 'Action' })), undefined);

const ix = (sectors: IndexActivities['sectors']): IndexActivities => ({ fetchedAt: '2026-12-25', asOf: '2026-12-31', sectors });
eq('deux noms, une activité', [...activityShares(ix({ 'Communication Services': { 'Wireless Telecommunication Services': 1, 'Diversified Telecommunication Services': 3, Media: 4 } })).get('Communication')!], [['Télécoms', 0.5], ['Médias et publicité', 0.5]]);
eq('majuscules du fichier', activityShares(ix({ 'Information Technology': { 'It Services': 2 } })).get('Technologie')!.get('Services informatiques'), 1);
eq('aucune activité sans nom français', Object.values(GICS).every(Boolean), true);

const expo = (sectors: Record<string, number>) => ({ exposure: { sectors, countries: {} } }) as Partial<Holding>;
const hs = [fund('iShares MSCI World UCITS ETF', undefined, expo({ Technologie: 60, Finance: 30, 'Autres secteurs': 10 })), fund('Euro Corp Bond UCITS ETF', undefined, expo({ Finance: 100 })),
  fund('Capgemini', undefined, { type: 'Action', sector: 'Technologie' } as Partial<Holding>), fund('Amundi CAC 40 UCITS ETF', undefined, expo({ Finance: 100 }))];
const pos = (i: number, value: number) => ({ ticker: hs[i].ticker, name: hs[i].name, envelopeId: 'p', value }) as unknown as ComputedPosition;
const ps = [pos(0, 1000), pos(1, 200), pos(2, 50), pos(3, 100)];
const subs = (i?: { subs?: { name: string; value: number }[] }) => i?.subs?.map(({ name, value }) => ({ name, value }));
const d = sectorDetail(ps, hs, { Capgemini: 'Information Technology Services' }, { world: all ? ix({ 'Information Technology': { Software: 30, 'It Services': 10 }, Financials: { Banks: 20 } }) : ix({}) });
eq('mêmes totaux que les secteurs', d.items.map((i) => [i.label, i.value]), [['Technologie', 650], ['Finance', 600], ['Autres secteurs', 100]]);
eq('l’action rejoint le sous-secteur de l’ETF', subs(d.items[0]), [{ name: 'Logiciels', value: 450 }, { name: 'Services informatiques', value: 200 }]);
eq('action rangée comme dans les indices', sectorDetail([pos(2, 50)], hs, { Capgemini: 'Semiconductor Equipment & Materials' }, {}).items[0].subs?.[0].name, 'Semi-conducteurs');
eq('obligations à part, sans détail en dernier', subs(d.items[1]), [{ name: 'Banques', value: 300 }, { name: 'Obligations', value: 200 }, { name: 'Sans détail', value: 100 }]);
eq('sous-secteur : tes lignes dedans', d.items[0].subs?.[1].lines, [{ name: 'iShares MSCI World UCITS ETF', value: 150 }, { name: 'Capgemini', value: 50 }]);
eq('secteur : tes lignes dedans', d.items[0].lines, [{ name: 'iShares MSCI World UCITS ETF', value: 600 }, { name: 'Capgemini', value: 50 }]);
eq('fonds aux secteurs saisis : estimé', [d.estimated, d.asOf], [['iShares MSCI World UCITS ETF'], '2026-12-31']);
eq('indice pas encore lu : rien d’inventé', sectorDetail([ps[0]], hs, {}, {}).items[0].subs?.map((s) => ({ name: s.name, value: s.value })), [{ name: 'Sans détail', value: 600 }]);

(async () => {
  eq('indice inconnu', (await handleIndexCompanies({ id: 'toString' })).status, 400);
  globalThis.fetch = (async () => new Response('', { status: 500 })) as typeof fetch;
  eq('site en panne', (await handleIndexCompanies({ id: 'em' })).status, 502);
  console.log(`v56 : ${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
})();
