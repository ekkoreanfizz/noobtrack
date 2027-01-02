/** SCPI trouvées par leur nom (absentes de Yahoo), valeur de la part saisie et jamais cherchée en Bourse. Chiffres inventés. */
import { findScpi, SCPI_LIST, scpiTicker } from '@/scpi';
import { needsFetch, needsTer } from '@/fundFetch';
import { officialPrice, parseScpiPrices, withScpiPrices } from '@/scpiPrices';
import bundled from '../../scpi.json';
import { ISIN_SHAPE, isManual } from '@/insurerQuotes';
import type { AppState, Holding } from '@/types';

let good = 0, bad = 0;
const ok = (n: string, c: boolean) => { if (c) good++; else { bad++; console.log('KO ', n); } };
const first = (q: string) => findScpi(q)[0]?.name;

for (const [q, name] of [['Iroko Zen', 'Iroko Zen'], ['irokozen', 'Iroko Zen'], ['SCPI Transition Europe', 'Transitions Europe'], ['epargne pierre', 'Épargne Pierre'], ['coeur de regions', 'Cœur de Régions'], ['activ immo', 'ActivImmo'],
  ['PFO2', 'Perial O2 (PFO2)'], ['corum origin', 'Corum Origin'], ['QS0002005629', 'Remake Live'], ['fr001400ega8', 'Transitions Europe'], ['scpi linxea iroko', 'Iroko Atlas'], ['sofidy europe', 'Sofidy Europe Invest'], ['Efimmo', 'Efimmo 1']]) ok(`« ${q} » trouve ${name} (${first(q)})`, first(q) === name);
ok('chaque SCPI se trouve par son propre nom', SCPI_LIST.every((s) => first(s.name) === s.name));
ok('« scpi » et « SCPI Linxea » : toute la liste', findScpi('scpi').length === SCPI_LIST.length && findScpi('SCPI Linxea').length === SCPI_LIST.length);
ok('une action ne ramène pas de SCPI', ['Veolia', 'Air Liquide', 'VIE.PA', 'MC.PA', 'linxea', 'a'].every((q) => !findScpi(q).length));
ok('société de gestion', findScpi('corum').length === 4 && findScpi('sofidy').some((s) => s.name === 'Immorente'));
const isins = SCPI_LIST.flatMap((s) => s.isin ?? []);
ok('codes ISIN bien formés, sans doublon', isins.every((i) => ISIN_SHAPE.test(i)) && new Set(isins).size === isins.length);
ok('codes de ligne tous différents', new Set(SCPI_LIST.map(scpiTicker)).size === SCPI_LIST.length);
const h = { id: 'a', name: 'Immorente', ticker: 'QS0002006011', isin: 'QS0002006011', type: 'SCPI', qty: 1, pru: 300, price: 300, envelopeId: 'av', sectors: [], dividend: 0 } as unknown as Holding;
ok('ni cours, ni justETF, ni frais d’ETF cherchés', isManual({ brokerEnvelopes: [] }, h) && !needsFetch(h) && !needsTer(h));
const list = parseScpiPrices(bundled) ?? [], known = new Set(SCPI_LIST.map((s) => s.name));
ok('scpi.json : lisible, chaque nom connu, sans doublon', list.length >= 30 && list.every((p) => known.has(p.name) && p.source.startsWith('https://')) && new Set(list.map((p) => p.name)).size === list.length);
ok('fichier abîmé refusé', parseScpiPrices({ error: 'x' }) === null && parseScpiPrices({ prices: [{ name: 'X', price: '12' }] }) === null);
const fake = [{ name: 'Immorente', price: 306, read: '2026-12-21', source: 'https://a' }];
ok('prix retrouvé par le code, même renommée', officialPrice({ ...h, name: 'Ma SCPI' }, fake)?.price === 306 && officialPrice({ name: 'IMMORENTE', ticker: 'X' }, fake)?.price === 306 && !officialPrice({ name: 'Iroko Zen', ticker: 'X' }, fake));
const after = (x: Partial<Holding>) => withScpiPrices({ holdings: [{ ...h, ...x }] } as unknown as AppState, fake).holdings[0].price;
ok('valeur mise à jour', after({}) === 306);
ok('valeur tapée à la main gardée', after({ ownUnit: true }) === 300);
ok('part divisée par dix : rien changé tout seul', after({ price: 3060 }) === 3060);
ok('une action n’est pas touchée', after({ type: 'Action' }) === 300);
console.log(`SCPI : ${good} OK, ${bad} KO`); if (bad) process.exitCode = 1;
