import { feedAllowed } from '../../server/feeds';
import { chaptersOf, FRIDAY_CHANNEL } from '@/feeds';
import { sameName, titleLabel, titlesOf } from '@/videoTitles';

// 1.9.2 : titres lus dans le sommaire de la vidéo du vendredi (deux façons d’écrire de l’auteur).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const syms = (d: string) => titlesOf(chaptersOf(d)).map((t) => t.symbol ?? `?${t.label}`);

eq('un titre par chapitre', syms('00:00 TEASER\n01:03 INTRODUCTION\n04:52 BIOMÉRIEUX\n09:02 SOCIÉTÉ GÉNÉRALE\n1:08:40 LVMH\n1:43:51 BILAN'), ['BIM.PA', 'GLE.PA', 'MC.PA']);
eq('codes groupés, indices et thèmes écartés', syms('00:00 INTRO\n19:13 IMAGE\n38:44 MACRO\n48:13 ACHATS SNDK/BSX\n51:52 CAC/SMALL/MID\n54:04 ASML/SAF/TTE\n1:01:44 SAN/CA/MC\n1:32:21 PROJETS 2027'), ['SNDK', 'BSX', 'ASML.AS', 'SAF.PA', 'TTE.PA', 'SAN.PA', 'CA.PA', 'MC.PA']);
eq('tiret, noms groupés', syms('00:00 – INTRO\n12:00 – PÉTROLE/INFLATION\n58:20 – TOTAL/LEGRAND\n1:04:17 – ST-GOBAIN/AIR FRANCE/HERMÈS'), ['TTE.PA', 'LR.PA', 'SGO.PA', 'AF.PA', 'RMS.PA']);
eq('titre inconnu : gardé par son nom, jamais deviné', syms('00:00 INTRO\n10:00 SAFRAN\n20:00 ALSTOM/ZZTITRE\n30:00 FIN'), ['SAF.PA', 'ALO.PA', '?ZZTITRE']);
eq('un titre une seule fois', syms('00:00 INTRO\n10:00 ALPHABET / GOOGLE\n20:00 LVMH/MC'), ['GOOGL', 'MC.PA']);
eq('minute du chapitre', titlesOf(chaptersOf('00:00 INTRO\n10:00 ORANGE\n1:05:10 BNP PARIBAS'))[1].at, 3910);
eq('caractères invisibles', chaptersOf('00:00\u200b\u200b Introduction\n6:05 Le Top / Flop\n20:00 Indices')[0].title, 'Introduction');
eq('recherche : même nom, Paris d’abord', sameName('EXEMPLE', [{ symbol: 'EXM', name: 'Exemple SA', type: 'Action' }, { symbol: 'EXM.PA', name: 'Exemple SA', type: 'Action' }]), 'EXM.PA');
eq('recherche : nom voisin refusé', sameName('EXEMPLE', [{ symbol: 'EXP.PA', name: 'Exemplaire SA', type: 'Action' }, { symbol: 'E.PA', name: 'Exemple ETF', type: 'ETF' }]), null);
eq('noms lisibles', ['SCHNEIDER ELECTRIC', 'LVMH', 'TOTALENERGIES'].map(titleLabel), ['Schneider Electric', 'LVMH', 'TotalEnergies']);
eq('flux des vidéos longues et des directs acceptés', [FRIDAY_CHANNEL.url, FRIDAY_CHANNEL.url.replace('UULF', 'UULV')].map(feedAllowed), [true, true]);
eq('autre liste YouTube refusée', feedAllowed('https://www.youtube.com/feeds/videos.xml?playlist_id=PLabcdefghijklmnopqrstuv'), false);
console.log(`1.9.2 : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
