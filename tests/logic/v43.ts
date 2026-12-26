import { personPage, readChannel } from '../../server/channels';
import { chapterLabel, chaptersOf } from '@/feeds';
import { CHERON, PODCAST } from '@/follows';
import { titlesIn } from '@/useVideo';
import { wanted } from '@/useReleases';

let ok = 0, ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { ko++; console.log(`KO ${name} : ${a} au lieu de ${b}`); } };

const id = `UC${'a'.repeat(22)}`;
eq('adresses de chaîne', ['https://www.youtube.com/@Nom_1/videos?x=1', '@nom', 'youtube.com/channel/' + id, 'm.youtube.com/c/Nom'].map((u) => personPage(u)?.url),
  ['https://www.youtube.com/@Nom_1', 'https://www.youtube.com/@nom', 'https://www.youtube.com/channel/' + id, 'https://www.youtube.com/c/Nom']);
eq('nom de chaîne avec accent, copié du navigateur', personPage('https://www.youtube.com/@Ch%C3%A9ron')?.url, 'https://www.youtube.com/@Ch%C3%A9ron');
eq('Substack : son flux', ['https://Exemple.substack.com/p/point-hebdo-12', 'exemple.substack.com'].map((u) => personPage(u)?.url), Array(2).fill('https://exemple.substack.com/feed'));
eq('autres adresses refusées', ['https://medium.com/@x', 'https://youtube.com.pirate.fr/@x', 'http://127.0.0.1/@x', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://pirate.fr/?youtube.com/@x', '', 'https://www.youtube.com/@../../x'].map((u) => personPage(u)?.url ?? null).slice(0, 6), Array(6).fill(null));
eq('page de chaîne lue', readChannel(`<link rel="canonical" href="https://www.youtube.com/channel/${id}"><meta property="og:title" content="A &amp; B">`), { id, name: 'A & B' });
eq('page sans chaîne', readChannel('<html></html>'), null);

eq('deux lignes inversées dans un sommaire qui part de 0', chaptersOf('0:00 A\n5:49 B\n4:50 C').map((c) => c.title), ['A', 'C', 'B']);
eq('mots-dièse', ['#gold #SILVER #petrole', "Actualités de l'#or #gold"].map(chapterLabel), ['Gold · SILVER · petrole', "Actualités de l'or · gold"]);

const v = (title: string, videoId: string, text = '') => ({ title, videoId, text, link: `https://www.youtube.com/watch?v=${videoId}`, date: '2026-12-20', image: null });
const list = [v('BOURSE : exemple', 'a'), v('Les privilèges', 'b'), { ...v('Article', 'c'), videoId: undefined }];
eq('Le Podcast de la Bourse : bourse seulement ; les autres : tout', [wanted(PODCAST, list), wanted(CHERON, list)].map((l) => l.map((x) => x.videoId)), [['a'], ['a', 'b']]);
const video = { ...v('Point de marché', 'a'), chapters: [], channel: CHERON };
eq('titres : ceux du résumé, puis ceux de la transcription collée', [
  titlesIn(video, [{ id: 'a', date: '', channel: '', title: '', short: '', points: [], titles: [{ time: '1:00', at: 60, label: 'Orange', symbol: 'ORA.PA' }] }], {}).map((t) => t.symbol),
  titlesIn(video, [], { a: [{ label: 'Safran', symbol: 'SAF.PA', at: 1, time: '0:01', quotes: [], count: 1 } as never] }).map((t) => t.symbol)], [['ORA.PA'], ['SAF.PA']]);
console.log(`v43 : ${ok} OK, ${ko} KO`); if (ko) process.exit(1);
