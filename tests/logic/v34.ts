import { companyPhrases, findCompanies, parseDayNews, parseScores, shortVerdict, toneOf, type Filter } from '@/scores';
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
ok('actualité : fichier inattendu → rien', parseDayNews({ v: 1, date: 'hier', titre: 'T', resume: 'R' }) === null);
ok('phrase du haut : ni prix ni graphique', shortVerdict('Fondamentaux solides, bonne croissance, prix moyen face à ses gains et cours sous sa moyenne de 10 mois.') === 'Fondamentaux solides, bonne croissance.');
ok('phrase du haut : société financière et perte', shortVerdict('Fondamentaux fragiles, elle vient de perdre de l\'argent. C\'est une société financière : son cash et sa dette ne se lisent pas comme ceux des autres, donc la note regarde surtout ce qu\'elle gagne.') === 'Fondamentaux fragiles, elle vient de perdre de l\'argent.');
const said = companyPhrases({ ...s.list[0], good: ['Les ventes montent.', 'Elle ne se paie pas cher face à son bénéfice annuel.', 'L\'action est plutôt calme.'], bad: ['Elle perd de l\'argent.', 'Le prix est élevé.', 'Le cours est sous sa moyenne de 10 mois.', 'L\'action bouge beaucoup.'] });
ok('pour et contre : l’entreprise seulement', said.good.join() === 'Les ventes montent.' && said.bad.join() === 'Elle perd de l\'argent.');
ok('entreprise : même mot que la note', scoreVerdict(s.list[0])?.word === 'Solide' && scoreVerdict(null) === null);
