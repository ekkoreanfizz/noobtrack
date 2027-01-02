/** SCPI trouvées par leur nom (absentes de Yahoo), valeur de la part saisie et jamais cherchée en Bourse. Chiffres inventés. */
import { findScpi, SCPI_LIST, scpiTicker } from '@/scpi';
import { needsFetch, needsTer } from '@/fundFetch';
import { ISIN_SHAPE, isManual } from '@/insurerQuotes';
import type { Holding } from '@/types';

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
console.log(`SCPI : ${good} OK, ${bad} KO`); if (bad) process.exitCode = 1;
