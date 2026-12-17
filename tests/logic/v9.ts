import { parseFeed, feedAllowed, htmlText } from '../../server/feeds';
import { chaptersOf, chapterLabel, excerpt, linesIn, substackFeed, weeklyVideo } from '@/feeds';
import { changeOverDays, rotation, rotationSentence } from '@/sectorRotation';
import type { Candle } from '@/priceStats';
import type { ComputedPosition } from '@/positions';

// 1.5.0 : flux Substack et YouTube, sommaire de la vidéo, rotations sectorielles. Données fictives.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown, tol = 0.01) => {
  const pass = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); }
};

// Adresses lues : seulement un Substack ou une chaîne YouTube.
eq('flux : Substack accepté', feedAllowed('https://exemple.substack.com/feed'), true);
eq('flux : YouTube accepté', feedAllowed('https://www.youtube.com/feeds/videos.xml?channel_id=UCThl4vA0pKxcCu8TCv5T1hQ'), true);
eq('flux : autre site refusé', feedAllowed('https://evil.example.com/feed'), false);
eq('flux : adresse locale refusée', feedAllowed('http://127.0.0.1:5173/api/donnees'), false);
eq('flux : faux Substack refusé', feedAllowed('https://exemple.substack.com.evil.com/feed'), false);
eq('Substack depuis un article', substackFeed('https://Exemple.substack.com/p/point-hebdo-12'), 'https://exemple.substack.com/feed');
eq('Substack sans https', substackFeed('exemple.substack.com'), 'https://exemple.substack.com/feed');
eq('pas un Substack', substackFeed('https://medium.com/@x'), null);

const rss = `<?xml version="1.0"?><rss><channel><title>Blog</title>
<item><title><![CDATA[Point Hebdo #2]]></title><link>https://exemple.substack.com/p/point-hebdo-2</link><pubDate>Sun, 13 Dec 2026 08:30:32 GMT</pubDate>
<description><![CDATA[Court résumé]]></description><enclosure url="https://img.example/a.png" type="image/png"/>
<content:encoded><![CDATA[<p>Cette semaine, <b>Saint-Gobain</b> &amp; les banques.</p><p>Deuxième paragraphe.</p>]]></content:encoded></item>
<item><title>Ancien &#233;pisode</title><link>https://exemple.substack.com/p/ancien</link><pubDate>Sun, 06 Dec 2026 08:30:00 GMT</pubDate><description>Texte</description></item>
</channel></rss>`;
const items = parseFeed(rss);
eq('RSS : 2 articles', items.length, 2);
eq('RSS : titre CDATA', items[0].title, 'Point Hebdo #2');
eq('RSS : texte sans balises', items[0].text, 'Cette semaine, Saint-Gobain & les banques.\nDeuxième paragraphe.');
eq('RSS : image', items[0].image, 'https://img.example/a.png');
eq('RSS : entité numérique', items[1].title, 'Ancien épisode');
eq('HTML : script retiré', htmlText('<p>a</p><script>alert(1)</script><p>b</p>'), 'a\nb');

const atom = `<feed><entry><yt:videoId>abc123DEF45</yt:videoId><title>Court extrait</title><link rel="alternate" href="https://www.youtube.com/shorts/abc123DEF45"/><published>2026-12-16T10:00:00+00:00</published><media:group><media:description>Un extrait</media:description></media:group></entry>
<entry><yt:videoId>xyz987UVW65</yt:videoId><title>BOURSE : la semaine</title><link rel="alternate" href="https://www.youtube.com/watch?v=xyz987UVW65"/><published>2026-12-11T10:52:48+00:00</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/x/hq.jpg"/><media:description>Intro du livre
00:00 INTRO
08:22 SAISONNALITÉ
13:46 PUBLICATIONS
27:32 RÉCAP ÉCO
38:44 MACRO
51:52 CAC/SMALL/MID
54:04 ASML/SAF/TTE/NEX/AF
1:01:44 SAN/SGO/ENGI/CA/MC
1:32:21 PROJETS 2027</media:description></media:group></entry></feed>`;
const vids = parseFeed(atom);
eq('Atom : 2 vidéos', vids.length, 2);
eq('Atom : identifiant', vids[1].videoId, 'xyz987UVW65');
eq('Atom : miniature', vids[1].image, 'https://i.ytimg.com/vi/x/hq.jpg');
const w = weeklyVideo(vids);
eq('vidéo de la semaine : la longue, pas l’extrait', w?.videoId, 'xyz987UVW65');
eq('sommaire : 9 chapitres', w?.chapters.length, 9);
eq('sommaire : 1:01:44 en secondes', w?.chapters[7].at, 3704);
eq('sommaire : 08:22', w?.chapters[1].at, 502);
eq('sommaire : thème lisible', chapterLabel('RÉCAP ÉCO'), 'Récap éco');
eq('sommaire : codes séparés', chapterLabel('SAN/SGO/ENGI'), 'SAN · SGO · ENGI');
const longDesc = `${'Présentation de la chaîne et des partenaires. '.repeat(90)}\n✅ LES CHAPITRES\n\n00:00 INTRO\n08:22 SAISONNALITÉ\n13:46 PUBLICATIONS\n27:32 RÉCAP ÉCO\n38:44 MACRO\n51:52 CAC\n54:04 ASML/SAF\n1:01:44 SAN/SGO\n1:32:21 PROJETS 2027\n\n${'Avertissement sur les risques. '.repeat(40)}`;
const longFeed = parseFeed(`<feed><entry><yt:videoId>xyz987UVW65</yt:videoId><title>Longue</title><link rel="alternate" href="https://www.youtube.com/watch?v=xyz987UVW65"/><published>2026-12-11T10:52:48+00:00</published><media:group><media:title>Longue</media:title><media:description>${longDesc}</media:description></media:group></entry></feed>`);
eq('description longue : sommaire gardé', weeklyVideo(longFeed)?.chapters.length, 9);
eq('Atom : titre sans media:title', longFeed[0].title, 'Longue');
eq('sommaire : heures dans le désordre refusées', chaptersOf('10:00 A\n05:00 B\n20:00 C').length, 0);

const pos = (ticker: string, name: string, qty = 10) => ({ ticker, name, qty, envelopeId: 'e', value: 100 } as unknown as ComputedPosition);
const mine = [pos('SGO.PA', 'Saint-Gobain'), pos('CA.PA', 'Carrefour'), pos('NEX.PA', 'Nexans'), pos('VIE.PA', 'Veolia', 0)];
eq('lignes citées : code SGO', linesIn('SAN SGO ENGI CA MC', mine), ['Saint-Gobain']);
eq('lignes citées : code de 2 lettres ignoré', linesIn('CA', mine), []);
eq('lignes citées : nom entier', linesIn('Cette semaine, Saint-Gobain & les banques.', mine), ['Saint-Gobain']);
eq('lignes citées : ligne vendue ignorée', linesIn('Veolia', mine), []);
eq('lignes citées : pas un bout de mot', linesIn('ANNEXES', mine), []);
eq('extrait coupé sur un mot', excerpt('un deux trois quatre', 12), 'un deux…');

// Rotations : écart de chaque secteur avec le marché.
const serie = (start: string, n: number, from: number, to: number): Candle[] => Array.from({ length: n }, (_, i) => {
  const d = new Date(new Date(start).getTime() + i * 86400000).toISOString().slice(0, 10);
  const c = from + ((to - from) * i) / (n - 1);
  return { date: d, close: c, high: c, low: c, volume: null };
});
eq('variation sur 30 jours', changeOverDays(serie('2026-11-01', 46, 100, 145), 30)?.pct, (145 / 115 - 1) * 100);
eq('trop court', changeOverDays(serie('2026-12-01', 10, 100, 110), 30), null);
const c: Record<string, Candle[]> = {
  'EXSA.DE': serie('2026-11-01', 46, 100, 95), 'EXV4.DE': serie('2026-11-01', 46, 100, 100), 'EXH9.DE': serie('2026-11-01', 46, 100, 99),
  'EXV1.DE': serie('2026-11-01', 46, 100, 85), 'EXV3.DE': serie('2026-11-01', 46, 100, 90), 'EXH4.DE': serie('2026-11-01', 46, 100, 95.3),
};
const r = rotation('europe', 30, c)!;
eq('rotation : santé en tête', r.rows[0].label, 'Santé');
eq('rotation : banques en dernier', r.rows[r.rows.length - 1].label, 'Banques');
eq('rotation : fonds sans cours signalés', [r.missing.slice(0, 2), r.missing.length], [['Énergie (pétrole, gaz)', 'Automobile'], 14]);
eq('rotation : phrase', rotationSentence(r, 'Sur un mois'), 'Sur un mois, la santé et les services publics font mieux que le marché ; les banques et la Tech font moins bien (marché −3,4\u00a0%) : le marché joue la prudence.');
const flat = rotation('europe', 30, { 'EXSA.DE': c['EXSA.DE'], 'EXV4.DE': c['EXSA.DE'], 'EXV1.DE': c['EXSA.DE'], 'EXV3.DE': c['EXSA.DE'] })!;
eq('rotation : rien de net', rotationSentence(flat, 'Sur un mois'), 'Sur un mois, tous les secteurs suivent à peu près le marché (−3,4\u00a0%) : pas de rotation nette.');

console.log(`v9 : ${ok} OK, ${ko} KO`);
if (ko) process.exitCode = 1;
