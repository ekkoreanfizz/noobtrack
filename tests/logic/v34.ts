import { findCompanies, parseDayNews, parseScores, toneOf, type Filter } from '@/scores';

const ok = (name: string, cond: boolean) => console.log(cond ? 'OK' : 'KO', name);
const why = [['Une cause.', 'Journal', 'https://exemple.fr/a'], ['Lien refusé.', 'Journal', 'javascript:alert(1)']];
const file = { v: 1, date: '2026-12-24', phrases: ['Avis A.', 'Fort.', 'Faible.'], titres: [
  ['AAA.PA', 'Électro Un', 'France', 'Santé', 50, 60, 20, 70, 40, 30, null, 0, [1, 99], [2], [], why],
  ['BBB', 'Beta', 'États-Unis', 'Technologie', 80, null, 90, 70, 40, 30, 91, 0, [], [], [], []],
  ['CCC', 'Gamma', 'États-Unis', 'Technologie', 60, 95, 90, 70, 40, 30, 99, 0, [], [], [], []],
  ['DDD', 'Sans note', 'France', 'Santé', null, 60, 20, 70, 40, 30, null, 0, [], [], [], []], 'illisible'] };
const s = parseScores(file)!;
ok('scores : lignes sans note ou illisibles écartées', s.list.map((c) => c.symbol).join() === 'AAA.PA,BBB,CCC');
ok('scores : phrases retrouvées, numéro inconnu écarté', s.list[0].verdict === 'Avis A.' && s.list[0].good.join() === 'Fort.' && s.list[0].bad.join() === 'Faible.');
ok('scores : seulement des liens https', s.list[0].why.length === 1);
ok('scores : autre version ou réponse en erreur → rien', parseScores({ ...file, v: 2 }) === null && parseScores({ error: 'x' }) === null && parseScores(null) === null);
const f: Filter = { text: '', country: '', sector: '', sort: 'global', gems: false };
const ids = (p: Partial<Filter>) => findCompanies(s.list, { ...f, ...p }).map((c) => c.symbol).join();
ok('recherche : sans accent, plusieurs mots', ids({ text: 'electro france' }) === 'AAA.PA' && ids({ text: 'electro états' }) === '');
ok('tri : la meilleure d’abord, sans note en dernier', ids({}) === 'BBB,CCC,AAA.PA' && ids({ sort: 'long' }) === 'CCC,AAA.PA,BBB');
ok('pépites : par ressemblance', ids({ gems: true }) === 'CCC,BBB');
ok('filtres : pays et secteur', ids({ country: 'France' }) === 'AAA.PA' && ids({ sector: 'Santé', country: 'États-Unis' }) === '');
ok('couleurs : 67 et 34', [67, 66, 34, 33, null].map(toneOf).join() === 'good,mid,mid,bad,none');
const n = parseDayNews({ v: 1, date: '2026-12-24', titre: 'T', resume: 'R', jour: [['A', 'b', 'S', 'https://a.fr'], ['A', 'b', 'S', 'http://a.fr']], fond: [], indices: [['CAC 40', 'France', 1, 0, -1], ['X', 'Y', 2, 0, 0]] })!;
ok('actualité : lien non sûr et tendance inconnue écartés', n.day.length === 1 && n.indices.length === 1 && n.indices[0].long === -1);
ok('actualité : fichier inattendu → rien', parseDayNews({ v: 1, date: 'hier', titre: 'T', resume: 'R' }) === null);
