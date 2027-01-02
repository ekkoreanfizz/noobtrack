import { companyPhrases, editionName, isMorning, newsNote, findCompanies, parseDayNews, parseScores, shortVerdict, toneOf, type Filter, lostOn, partsOf } from '@/scores';
import { bestOf, columnsOf, peersTitle, rankOf, type PeerRow } from '@/peerFigures';
import { tradeOf } from '@/trades';
import { figuresOf } from '../../server/compare';
import { parseAccounts } from '../../server/valuationSources';
import { scoreVerdict } from '@/glance';

const ok = (name: string, cond: boolean) => console.log(cond ? 'OK' : 'KO', name);
const why = [['Une cause.', 'Journal', 'https://exemple.fr/a'], ['Lien refusé.', 'Journal', 'javascript:alert(1)']];
const file = { v: 1, date: '2026-12-24', phrases: ['Avis A.', 'Fort.', 'Faible.'], titres: [
  ['AAA.PA', 'Électro Un', 'France', 'Santé', 50, 60, 20, 70, 40, 30, 0, [1, 99], [2], [], why, ['2026-12-25', 'Ce qu’elle fait.', why, why, ['bientôt', 'À voir.']]],
  ['BBB', 'Beta', 'États-Unis', 'Technologie', 80, null, 90, 70, 40, 30, 0, [], [], [], [], ['2026-12-25', 'Sans source.', [], [], [null, 'À voir.']]],
  ['CCC', 'Gamma', 'États-Unis', 'Technologie', 60, 95, 90, 70, 40, 30, 0, [], [], [], []],
  ['DDD', 'Sans note', 'France', 'Santé', null, 60, 20, 70, 40, 30, 0, [], [], [], []], 'illisible'] };
const s = parseScores(file)!;
ok('scores : lignes sans note ou illisibles écartées', s.list.map((c) => c.symbol).join() === 'AAA.PA,BBB,CCC');
ok('scores : phrases retrouvées, numéro inconnu écarté', s.list[0].verdict === 'Avis A.' && s.list[0].good.join() === 'Fort.' && s.list[0].bad.join() === 'Faible.');
ok('scores : seulement des liens https', s.list[0].why.length === 1);
ok('analyse : liens https seulement, date inconnue écartée', s.list[0].analysis?.helps.length === 1 && s.list[0].analysis.next.date === null && s.list[0].analysis.next.text === 'À voir.');
ok('analyse : sans source ou absente → rien', s.list[1].analysis === null && s.list[2].analysis === null);
ok('scores : autre version ou réponse en erreur → rien', parseScores({ ...file, v: 2 }) === null && parseScores({ error: 'x' }) === null && parseScores(null) === null);
const f: Filter = { text: '', country: '', sector: '', sort: 'global' };
const ids = (p: Partial<Filter>) => findCompanies(s.list, { ...f, ...p }).map((c) => c.symbol).join();
ok('recherche : sans accent, plusieurs mots', ids({ text: 'electro france' }) === 'AAA.PA' && ids({ text: 'electro états' }) === '');
ok('tri : la meilleure d’abord, sans note en dernier', ids({}) === 'BBB,CCC,AAA.PA' && ids({ sort: 'long' }) === 'CCC,AAA.PA,BBB');
ok('filtres : pays et secteur', ids({ country: 'France' }) === 'AAA.PA' && ids({ sector: 'Santé', country: 'États-Unis' }) === '');
ok('couleurs : 67 et 34', [67, 66, 34, 33, null].map(toneOf).join() === 'good,mid,mid,bad,none');
const n = parseDayNews({ v: 1, date: '2026-12-24', titre: 'T', resume: 'R', jour: [['A', 'b', 'S', 'https://a.fr'], ['A', 'b', 'S', 'http://a.fr']], fond: [], indices: [['CAC 40', 'France', 1, 0, -1], ['X', 'Y', 2, 0, 0]] })!;
ok('actualité : lien non sûr et tendance inconnue écartés', n.day.length === 1 && n.indices.length === 1 && n.indices[0].long === -1);
ok('actualité : heure facultative, écartée si elle est mal écrite', n.time === null && parseDayNews({ v: 1, date: '2026-12-28', heure: '9 h 52', titre: 'T', resume: 'R' })!.time === '9 h 52' && parseDayNews({ v: 1, date: '2026-12-28', heure: '<b>', titre: 'T', resume: 'R' })!.time === null);
const ed = (date: string, heure?: string) => ({ date, heure, titre: 'T', resume: 'R', jour: [['A', 'b', 'S', 'https://a.fr']] });
const two = parseDayNews({ v: 1, ...ed('2026-12-31', '22 h 49'), autre: ed('2026-12-31', '9 h 53') })!;
ok('actualité : le matin gardé à côté du soir', two.other?.time === '9 h 53' && isMorning(two.other) && !isMorning(two));
ok('actualité : pas deux fois le soir ; un matin sans rien de nouveau reste', parseDayNews({ v: 1, ...ed('2026-12-31', '22 h 49'), autre: ed('2026-12-30', '22 h 49') })!.other === null && parseDayNews({ v: 1, ...ed('2026-12-31', '22 h 49'), autre: { ...ed('2026-12-31', '9 h 53'), jour: [] } })!.other?.day.length === 0 && n.other === null);
ok('actualité : noms des éditions', [['2026-12-31', 'Ce soir'], ['2027-01-01', 'Hier soir'], ['2027-01-02', 'Jeudi soir'], ['2027-01-20', '31 décembre soir']].every(([d, w]) => editionName(two, d) === w) && editionName(two.other!, '2026-12-31') === 'Ce matin');
ok('actualité : rien d’écrit aujourd’hui → dit, sans dire « rien de nouveau »', newsNote(two, new Date(2026, 11, 31, 23)) === null && newsNote(two, new Date(2027, 0, 2, 9))!.includes('vers 10 h') && newsNote(two, new Date(2027, 0, 2, 12))!.startsWith('Aucune actualité'));
ok('actualité : fichier inattendu → rien', parseDayNews({ v: 1, date: 'hier', titre: 'T', resume: 'R' }) === null);
ok('phrase du haut : ni prix ni graphique', shortVerdict('Fondamentaux solides, bonne croissance, prix moyen face à ses gains et cours sous sa moyenne de 10 mois.') === 'Fondamentaux solides, bonne croissance.');
ok('phrase du haut : société financière et perte', shortVerdict('Fondamentaux fragiles, elle vient de perdre de l\'argent. C\'est une société financière : son cash et sa dette ne se lisent pas comme ceux des autres, donc la note regarde surtout ce qu\'elle gagne.') === 'Fondamentaux fragiles, elle vient de perdre de l\'argent.');
const said = companyPhrases({ ...s.list[0], good: ['Les ventes montent.', 'Elle ne se paie pas cher face à son bénéfice annuel.', 'L\'action est plutôt calme.'], bad: ['Elle perd de l\'argent.', 'Le prix est élevé.', 'Le cours est sous sa moyenne de 10 mois.', 'L\'action bouge beaucoup.'] });
ok('pour et contre : l’entreprise seulement', said.good.join() === 'Les ventes montent.' && said.bad.join() === 'Elle perd de l\'argent.');
ok('entreprise : même mot que la note', scoreVerdict(s.list[0])?.word === 'Solide' && scoreVerdict(null) === null);

// « Pourquoi 55 sur 100 ? »
const su = { ...s.list[0], global: 55, basics: 80, growth: 59, price: 32 }, parts = partsOf(su)!;
ok('points : chaque partie, et leur somme fait la note', parts.map((p) => p.points).join() === '32,12,6,5' && lostOn(parts) === 'elle perd surtout des points sur le graphique et le prix');
ok('points : rien sans le détail, ni quand il ne colle pas à la note', partsOf({ ...su, growth: null }) === null && partsOf({ ...su, global: 95 }) === null);
ok('points : un arrondi ne dépasse jamais le maximum', partsOf({ ...su, global: 100, basics: 99, growth: 98, price: 99 })!.every((p) => p.points >= 0 && p.points <= p.max));

// « Concurrents »
ok('métier : les autres seulement, quatre au plus, rien hors liste', tradeOf('SU.PA').map((c) => c.ticker).join() === 'ABBN.SW,SIE.DE,ETN,LR.PA' && tradeOf('ZZZ').length === 0);
const fig = { end: '2025-12-31', per: 20, growth: 5, margin: 10, debt: 2, roe: 12 };
const rows: PeerRow[] = [{ ticker: 'A', name: 'A', own: true, score: 55, figures: fig }, { ticker: 'B', name: 'B', own: false, score: 70, figures: { ...fig, per: 0, debt: -1 } }, { ticker: 'C', name: 'C', own: false, score: null, figures: { ...fig, per: 30, debt: 0 } }];
ok('concurrents : place et prix', peersTitle(rows) === '2e note sur 2, et la moins chère selon le PER');
ok('concurrents : une perte ou pas de cash n’est jamais le meilleur', columnsOf(false).map((c) => bestOf(c, rows)).join('|') === '70|20,0|||aucune');
ok('concurrents : place par la note', JSON.stringify(rankOf('CCC', ['BBB', 'ZZZ'], s.list)) === '{"at":2,"of":2}' && rankOf('CCC', ['ZZZ'], s.list) === null);
const year = (end: string, x: number) => ({ end, v: { OperatingRevenue: x, NetIncomeCommonStockholders: 10, OperatingCashFlow: 20, TotalDebt: 50, CashAndCashEquivalents: 10, StockholdersEquity: 100, OrdinarySharesNumber: 10 } });
const acc = { currency: 'EUR', years: [year('2024-12-31', 100), year('2025-12-31', 110)], trailing: null }, q = figuresOf(acc, 20, 1)!;
ok('comparer : PER, ventes, marge, dette', q.per === 20 && Math.round(q.growth!) === 10 && Math.round(q.margin!) === 9 && q.debt === 2 && q.roe === 10);
ok('comparer : sans taux de change, pas de PER', figuresOf(acc, 20, null)!.per === null && figuresOf({ ...acc, years: [] }, 20, 1) === null);
const point = (type: string, asOfDate: string, raw: number) => ({ meta: { type: [type] }, [type]: [{ asOfDate, currencyCode: 'JPY', reportedValue: { raw } }] });
const odd = parseAccounts({ timeseries: { result: [point('annualNetIncomeCommonStockholders', '2025-12-31', 5), point('annualOrdinarySharesNumber', '2025-12-31', 1800), point('trailingNetIncomeCommonStockholders', '2026-09-30', 6), point('quarterlyOrdinarySharesNumber', '2026-09-30', 144)] } }, new Date('2026-12-25'));
ok('comptes : un nombre d’actions aberrant est écarté', odd.trailing?.v.OrdinarySharesNumber === 1800);
