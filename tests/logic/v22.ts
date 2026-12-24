import { lastKnown, videoOf } from '@/useLastVideo';
import summaries from '../../resumes.json';
import type { VideoSummary } from '@/useSummaries';
import { isCut, readArticle, readTranscript } from '@/textTitles';
import { chaptersOf } from '@/feeds';

// 1.9.3 : titres, thèmes et convictions d’un article ; titres d’une transcription collée. Textes inventés.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };

const A = readArticle([
  'Une semaine calme, où l’IA a encore occupé le marché. Le total des ventes monte.',
  '#Publications françaises', 'Safran', 'Les ventes montent de 4,2 % sur un an.', 'Personnellement, j’ai allégé ma position d’un tiers.',
  'Exemplaire SA', 'Je n’aime pas cette valeur, et depuis longtemps.',
  '#Conclusion', 'Je crois fortement à l’IA pour les dix prochaines années.', 'Nvidia et LVMH ont bougé, je préfère ne pas choisir entre les deux.', 'La couleur orange est à la mode.',
].join('\n'), [{ name: 'Groupe Inventé', symbol: 'INV.PA' }]);
const sym = (s: string) => A.titles.find((t) => t.symbol === s);
eq('titre avec sa partie', [sym('SAF.PA')?.own, sym('SAF.PA')?.quotes], [true, ['Personnellement, j’ai allégé ma position d’un tiers.']]);
eq('nom inconnu gardé tel quel, avec sa phrase', A.titles.find((t) => t.label === 'Exemplaire SA')?.quotes, ['Je n’aime pas cette valeur, et depuis longtemps.']);
eq('titres cités', [!!sym('NVDA'), !!sym('MC.PA')], [true, true]);
eq('mots courants écartés (« total », « orange »)', [sym('TTE.PA'), sym('ORA.PA')], [undefined, undefined]);
eq('phrase sur deux titres : donnée à aucun', [sym('NVDA')?.quotes, sym('MC.PA')?.quotes], [[], []]);
eq('conviction générale', A.views.includes('Je crois fortement à l’IA pour les dix prochaines années.'), true);
eq('thème compté', A.themes, [{ label: 'Intelligence artificielle', count: 2 }]);
eq('phrase avec un autre nom propre : pas attribuée au titre', readArticle('Safran\nJe garde toujours autant de Machinchose en portefeuille cette année.').titles[0].quotes, []);
eq('titre de l’utilisateur cherché', readArticle('Cette semaine Groupe Inventé a publié ses comptes.', [{ name: 'Groupe Inventé', symbol: 'INV.PA' }]).titles[0]?.symbol, 'INV.PA');
eq('article coupé', [isCut('Début de l’article. Read more'), isCut('x '.repeat(2000))], [true, false]);

const T = '0:00\nbonsoir à tous\n6:10\non commence par safran\n12:05\npuis saint-\n12:09\ngobain et la couleur orange\n1:02:30\nnvidia et encore safran';
eq('transcription : première minute de chaque titre', readTranscript(T).map((m) => [m.symbol, m.at, m.label]), [['SAF.PA', 370, 'Safran'], ['SGO.PA', 725, 'Saint-Gobain'], ['NVDA', 3750, 'Nvidia']]);
eq('minute et mots sur la même ligne', readTranscript('6:10 on regarde LVMH\n1:02:30 puis Airbus').map((m) => [m.symbol, m.at]), [['MC.PA', 370], ['AIR.PA', 3750]]);
eq('minute répétée en toutes lettres', readTranscript('6:056 minutes et 5 secondes on regarde LVMH')[0]?.at, 365);
eq('sans minutes : rien', readTranscript('on regarde LVMH'), []);
eq('chapitre recopié dans la transcription : ignoré', readTranscript('6:10\nFocus sur LVMH\n6:11\nalors', [], chaptersOf('00:00 Intro\n6:10 Focus sur LVMH\n9:00 Fin')), []);
eq('page entière copiée : seule la transcription compte', readTranscript('0:00\nIntro\n9:00\nFin\n0:00\nbonsoir\n6:10\non regarde safran\n9:05\nfin\n4:00\nAirbus, une autre vidéo').map((m) => m.symbol), ['SAF.PA']);
const secs = (t: string) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);
const S = summaries as VideoSummary[];
eq('résumés livrés : minutes justes, rien de vide', S.flatMap((v) => [...v.points, ...(v.titles ?? [])].filter((p) => p.at !== secs(p.time))).length + S.filter((v) => !v.short || !v.points.length || v.id.length !== 11).length, 0);
eq('titres livrés dans l’ordre', S.every((v) => (v.titles ?? []).every((t, i, a) => !i || t.at > a[i - 1].at)), true);
const vu = { ...videoOf(S[0]), title: 'Lue', date: `${S[0].date}T10:00:00Z` };
const PB = S.filter((v) => v.channel === S[0].channel);
eq('YouTube en panne : dernière vidéo lue, ou résumé plus récent', [lastKnown(vu, PB)?.title, lastKnown({ ...vu, date: '2026-01-01T10:00:00Z' }, PB)?.videoId, lastKnown(undefined, PB)?.chapters.length, lastKnown(undefined, [])], ['Lue', S[0].id, S[0].titles?.length, null]);
console.log(`1.9.3 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
