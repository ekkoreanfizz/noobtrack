import { contacts, openContacts } from '@/maSupports';
import { parseHours } from '../../server/priceHistory';
import { longChannel } from '@/chartTrends';
import type { Candle } from '@/priceStats';
import { future, scaleOf } from '@/titleChart/axis';
import { testName, testTitle } from '@/titleChart/backtest';
import { candleSigns, outcome } from '@/titleChart/candles';
import { gaps, inShort, type Gap } from '@/titleChart/compare';
import { aloneData, titleData } from '@/titleChart/data';
import { brokenFloors, ceilings } from '@/titleChart/ceilings';
import { readsAsFund, weeklyLows } from '@/titleChart/fundZones';
import { autoZones, edited, noEdits, readTitle } from '@/titleChart/reading';
import { lastSeen } from '@/titleChart/lastSeen';
import { calmLows, offExcess } from '@/titleChart/excess';
import { reachedOn } from '@/titleChart/store';
import { span } from '@/titleChart/text';
import { longTiles, shortTiles } from '@/titleChart/tiles';
import type { Figure, Row, Slant } from '@/titleChart/types';
import { thin } from '@/titleChart/pointer';
import { bandOf, drawingOf, splitsFrom, standing, videoOf } from '@/titleChart/videoZones';
import { colored, inkOf } from '@/titleChart/zoneInk';
import { channelTop, oldTops, tighten, lastHigh, broken, brokenSince, lastLow, pastOf, refusals } from '@/titleChart/zones';

// Graphique d'un titre : zones, bande, canal, tracés à la main, alertes, bougies à l'heure. Cours inventés.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };
const month = (i: number) => new Date(Date.UTC(2010, i, 1)).toISOString().slice(0, 10);
const row = (i: number, o: number, h: number, l: number, c: number, v = 100): Row => [month(i), o, h, l, c, v];

(async () => {
  /* Support 90–100: refused twice, the second time with a wick 3 % below, then lost. */
  const path = [120, 110, 97, 115, 125, 130, 120, 112, 98, 118, 128, 135];
  const m = path.map((c, i) => row(i, path[i - 1] ?? 125, Math.max(c, path[i - 1] ?? 125) + 1, i === 8 ? 87.3 : c - 1, c, i === 8 ? 400 : 100));
  const z = { lo: 90, hi: 100 }, past = pastOf(m, z);
  eq('zone : deux rebonds', [past.floors, past.ceilings, past.crossed], [2, 0, null]);
  const r = refusals(m, z);
  eq('« oups » : une mèche 3 % dessous, clôture revenue', r.map((x) => +(x.oups * 100).toFixed(1)), [0, 3]);
  eq('volume du rejet : 4 fois l’habitude', Math.round(r[1].vol), 4);
  const lost = [...m, row(12, 135, 136, 80, 82), row(13, 82, 84, 78, 80), row(14, 80, 82, 78, 81)];
  eq('structure cassée : clôture nette sous la zone', [broken(m, z), broken(lost, z)], [false, true]);
  eq('cassée depuis la vidéo : le mois qui clôture dessous', brokenSince(lost, z, month(11)), month(12));
  eq('pas cassée si le cours était déjà dessous', brokenSince(lost, z, month(13)), null);
  eq('mois en cours : pas encore une cassure', brokenSince(lost.slice(0, 13), z, month(11)), null);
  const big = Array.from({ length: 30 }, (_, i) => { const c = 100 - Math.max(0, 6 - Math.abs(i - 18)) * 5 + Math.max(0, i - 18) * 2; return row(i, c, c + 1, c - 1, c); });
  eq('support récent majeur : du plus bas au corps', lastLow(big, big[29][4])?.lo, 69);

  const hill = (over: number) => Array.from({ length: 70 }, (_, i) => { const c = i <= 20 ? 60 + 2 * i : i <= 40 ? 100 - 1.5 * (i - 20) : 70 + ((over - 70) * (i - 40)) / 29; return row(i, c, c + 1, c - 1, c); });
  eq('ancien sommet franchi : devient un support', oldTops(hill(150), 150).map((x) => [x.lo <= 100, x.hi >= 100 && x.hi <= 101]), [[true, true]]);
  eq('sommet jamais franchi : pas un support', oldTops(hill(95), 95), []);

  eq('zone trop large : resserrée là où le cours se retourne', (({ lo, hi, whole }) => [Math.round(lo), Math.round(hi), whole])(tighten(m, { id: 'v0', src: 'v', lo: 70, hi: 100 }, 135)), [92, 100, { lo: 70, hi: 100 }]);
  eq('zone fine : pas touchée', tighten(m, { id: 'v0', src: 'v', lo: 93, hi: 100 }, 135).whole, undefined);

  /* A channel that rises 1 a month: lows every 24 months, tops half-way. */
  const wave = (i: number) => 50 + i + 40 * (0.5 - 0.5 * Math.cos((i / 24) * 2 * Math.PI));
  const daily: Candle[] = [], monthly: Candle[] = [];
  for (let i = 0; i < 204; i++) for (let k = 0; k < 21; k++) { const c = +(wave(i + k / 21) * (1 + 0.004 * Math.sin(i * 7 + k * 3))).toFixed(3); daily.push({ date: `${month(i).slice(0, 8)}${String(k + 1).padStart(2, '0')}`, open: +(c * 0.999).toFixed(3), close: c, high: +(c * 1.004).toFixed(3), low: +(c * 0.996).toFixed(3), volume: 10 }); }
  for (const p of daily) { const l = monthly[monthly.length - 1]; if (l?.date.slice(0, 7) === p.date.slice(0, 7)) Object.assign(l, { close: p.close, high: Math.max(l.high, p.high), low: Math.min(l.low, p.low) }); else monthly.push({ ...p }); }
  const d = titleData({ symbol: 'ZZZ.PA', unit: ' €', daily, monthly, hourly: null }), read = readTitle(d, 'Facile'), low = read.lines.find((l) => l.role === 'tendance')?.line, top = read.lines.find((l) => l.role === 'couvercle')?.line;
  eq('bande des creux : pente de 1 par mois', low && Math.abs(low.perMonth - 1) < 0.05, true);
  eq('haut du canal : parallèle au bas', [top?.perMonth === low?.perMonth, !!top?.channel], [true, true]);
  eq('haut du canal : posé sur les sommets', top?.channel && Math.abs(top.channel.up - 41) < 3, true);
  /* Two tops of the same summit, without coming back down in between, are one refusal: no top (Neurones 2024-2025). */
  const rising = (f: (i: number) => number) => Array.from({ length: 120 }, (_, i) => { const c = 50 + i + f(i); return row(i, c, c + 1, c - 1, c); }), base: Slant = { kind: 'support', from: { date: month(0), price: 49 }, perMonth: 1, thick: 2, touches: [{ date: month(0), price: 49 }], brokenAt: null, channel: null };
  const bump = (i: number, at: number) => Math.max(0, 80 - Math.abs(i - at) * 6);
  eq('haut de canal : deux refus séparés par un retour en bas', !!channelTop(rising((i) => bump(i, 40) + bump(i, 90)), base), true);
  eq('haut de canal : deux sommets côte à côte ne suffisent pas', channelTop(rising((i) => Math.max(bump(i, 80), i > 80 && i < 100 ? 60 : 0, bump(i, 100))), base), null);
  const peak = Array.from({ length: 60 }, (_, i) => { const c = 100 - Math.min(Math.abs(i - 40) * 2, 25); return row(i, c, c + 1, c - 1, c); });
  eq('dernier grand sommet : résistance', lastHigh(peak, peak[59][4])?.hi, 101);
  eq('dernier grand sommet : plus rien une fois dépassé en clôture', lastHigh([...peak, row(60, 104, 105, 103, 104)], 104), null);
  eq('jamais plus de 6 zones, 3 soutiens en Facile', autoZones(d, 'Complet').length <= 6 && autoZones(d, 'Facile').filter((x) => x.lo <= d.last[4]).length <= 3, true);
  /* An index fund: weekly lows never closed below since, three at most, the closest first. */
  const wk = (l: number[]) => l.map((c, i): Row => [new Date(Date.UTC(2020, 0, 6) + i * 7 * 864e5).toISOString().slice(0, 10), c, c + 1, c - 1, c, 0]);
  const dips = wk([100, 96, 92, 88, 92, 96, 100, 104, 100, 96, 100, 104, 108, 104, 100, 98, 102, 106, 110, 112, 111]);
  eq('ETF : derniers creux de la semaine, les plus proches d’abord', weeklyLows(dips, 111, 3).map((z) => [z.lo, z.hi <= z.lo * 1.05 && z.hi > z.lo]), [[97, true], [95, true], [87, true]]);
  eq('ETF : un creux cassé en clôture ne compte plus', weeklyLows(wk([...dips.map((x) => x[4]), 100, 93, 97, 101, 105]), 105, 3).map((z) => z.lo), [92, 87]);
  const fonds = titleData({ symbol: 'ZZZ.PA', unit: ' €', daily, monthly, hourly: null, fund: true });
  eq('ETF : 3 soutiens en Facile, 6 zones au plus, or lu comme un ETF, action non', [autoZones(fonds, 'Facile').filter((x) => x.lo <= d.last[4]).every((x) => x.id.startsWith('e')), autoZones(fonds, 'Facile').filter((x) => x.lo <= d.last[4]).length <= 3, autoZones(fonds, 'Complet').length <= 6, readsAsFund('GC=F'), readsAsFund('AI.PA')], [true, true, true, true, false]);
  /* A floor at 150 that held three times before it gave way, two old tops: over a price of 100. */
  const legs = [80, 120, 95, 160, 200, 151, 185, 152, 190, 150, 175, 100, 104], steps = legs.flatMap((a, i) => (i < legs.length - 1 ? Array.from({ length: 8 }, (_, k) => a + ((legs[i + 1] - a) * k) / 8) : [a, a]));
  const weeks = steps.map((c, i): Row => [new Date(Date.UTC(2020, 0, 6) + i * 7 * 864e5).toISOString().slice(0, 10), c, c + 1, c - 1, c, 0]), floors = brokenFloors(weeks, 100), months = steps.map((c, i) => row(i, c, c + 1, c - 1, c));
  eq('ancien soutien : trois rebonds au même prix, cassé depuis', [floors.length, floors[0]?.lo, floors[0]?.held], [1, 149, 3]);
  eq('anciens plafonds : l’ancien soutien et le plus haut sommet toujours là', ceilings(months, weeks, 100, [], false).filter((z) => z.lo === 149 || z.hi === 200).length, 2);
  eq('anciens plafonds : rien au-dessus d’un cours au plus haut', ceilings(months, weeks, 210, [], true), []);
  eq('anciens plafonds : jamais sur une zone déjà là', ceilings(months, weeks, 100, [{ id: 'v0', src: 'v', lo: 115, hi: 160 }], true).some((z) => z.lo < 160), false);
  eq('unités : pas d’heures sans cours à l’heure', d.units, ['j', 's', 'm']);
  eq('tuiles : une par zone et par bande', longTiles(d, read, false).length, read.zones.length + read.lines.length);
  eq('tuiles du moment : support, résistance, ligne', shortTiles(d, 'j').length, 3);
  const e = { ...noEdits(), add: [{ id: 'm0', lo: 60, hi: 64 }], sup: ['couvercle'], lig: { tendance: { p: 40, m: 0.5 } } }, mine = readTitle(d, 'Facile', e);
  eq('à la main : zone ajoutée, haut supprimé, bande inclinée', [mine.zones.some((x) => x.zone.id === 'm0' && x.zone.src === 'm'), mine.lines.length, mine.lines[0].line.perMonth, edited(e), edited(noEdits())], [true, 1, 0.5, true, false]);
  const teinte = { ...noEdits(), col: { c0: { c: '#1E7A4C', at: 42 }, couvercle: { c: '#1F5FA8' } } };
  eq('couleur choisie : suit sa zone, pas une autre du même rang ; bande ; compte à part des prix', [inkOf(teinte, 'c0', { lo: 40, hi: 44 }), inkOf(teinte, 'c0', { lo: 20, hi: 24 }), inkOf(teinte, 'couvercle'), inkOf(undefined, 'c0'), edited(teinte), colored(teinte)], ['#1E7A4C', undefined, '#1F5FA8', undefined, false, true]);
  const lu = { date: '2025-12-12', zones: [[50, 60], [20, 25], [90, 95]] as [number, number][] }, mois = (...c: number[]) => c.map((close, i) => ({ date: `2026-0${i}-01`.replace('2026-00', '2025-12'), close }));
  eq('vidéo : un support cassé depuis s\'efface, un plafond reste', [standing(lu, mois(80, 48))?.zones.length, standing(lu, mois(80, 40, 70))?.zones, standing({ ...lu, zones: [[50, 60]] }, mois(80, 40)), standing(null, [])], [3, [[20, 25], [90, 95]], null, null]);
  const mc = (close: number) => [{ date: '2026-02-01', close: 100 }, { date: '2026-06-01', close }];
  eq('vidéo : bande de Tino, sa date, effacée si un mois clôture dessous', [bandOf('MC.PA', mc(400))?.date, bandOf('MC.PA', mc(200)), bandOf('SU.PA', mc(400))?.date, bandOf('RMS.PA', mc(400))], ['2026-02-13', null, '2026-12-18', null]);
  const drawn = { ...d, video: { date: '2025-12-12', zones: [[60, 64]] as [number, number][] } }, alone = { ...read, lines: [], zones: read.zones.slice(0, 1).map((q) => ({ ...q, above: false, zone: { ...q.zone, lo: 57, hi: 61 } })) };
  eq('comparer : Tino en face de l’appli, et l’écart', gaps(drawn, alone, 'Facile').filter((g) => g.tino.startsWith('60')).map((g) => [g.appli.slice(0, 2), g.gap]), [['57', '5\u00a0% plus bas']]);
  eq('comparer : loin de Tino, la zone de l’appli est en plus', gaps(drawn, { ...alone, zones: alone.zones.map((q) => ({ ...q, zone: { ...q.zone, lo: 20, hi: 22 } })) }, 'Facile').map((g) => g.gap).slice(-2), ['pas trouvé', 'Tino ne l’a pas']);
  const g = (name: string, look: Gap['look']): Gap => ({ name, look, tino: '', appli: '', gap: '' });
  eq('comparer : en une phrase', [inShort([g('Support 1', 'proche'), g('Support 2', 'différent'), g('Support 3', 'en plus')]), inShort([g('Support 1', 'proche'), g('Support 2', 'en plus')]), inShort([g('Support 1', 'en plus')])], ['L’appli est d’accord avec Tino sur le support 1, pas sur le reste.', 'L’appli et Tino disent la même chose.', 'Tino n’a pas de support sous le cours : rien à comparer.']);
  /* 130 weeks up, a fall to the 100-week average, then `end` : what follows it. */
  const weekly = (end: number[]) => [...Array.from({ length: 130 }, (_, i) => 100 + i), ...end].map((close, i): Candle => ({ date: new Date(Date.UTC(2020, 0, 3 + i * 7)).toISOString().slice(0, 10), open: close, high: close, low: close, close, volume: 1 }));
  eq('moyenne 100 semaines : contact encore ouvert', openContacts(weekly([182, 185])).map((x) => [x.n, x.ago, Math.round(x.since * 10) / 10, x.end]), [[100, 1, 1.6, null]]);
  eq('moyenne 100 semaines : rebond, puis cassure', [contacts(weekly([182, 190, 205]), 100).map((x) => x.end), contacts(weekly([182, 170, 160]), 100).map((x) => x.end), openContacts(weekly([182, 190, 205]))], [['rebond'], ['cassée'], []]);
  eq('moyenne 100 semaines : revenir par en dessous n’est pas un contact', contacts(weekly([170, 160, 165, 183, 182]), 100).length, 0);
  eq('RSI : 10 bougies avant la première valeur, entre 0 et 100', [d.mood('m').findIndex((v) => v !== null), d.mood('m').every((v) => v === null || (v >= 0 && v <= 100))], [10, true]);
  eq('l’appli seule : ni zones ni bande de la vidéo', [aloneData(drawn).video, aloneData(drawn).band], [null, null]);
  const deux = [{ date: '2027-03-01', from: 1, to: 2 }], avant = [{ date: '2026-07-08', from: 20, to: 21 }];
  eq('split : les prix lus dans la vidéo suivent ceux de Yahoo', [drawingOf('ITP.PA', deux)?.zones, drawingOf('ITP.PA', avant)?.zones, drawingOf('SU.PA', deux)?.line?.slice(1, 3), drawingOf('SU.PA', deux)?.up?.[0]], [[[6.7, 8.2]], [[13.4, 16.4]], [30.15, 0.905], 42.5]);
  eq('stylo : un trait droit garde ses deux bouts, un angle garde sa pointe', [thin([[0, 0], [5, 0.2], [10, 0]]), thin([[0, 0], [5, 9], [10, 0]]).length], [[[0, 0], [10, 0]], 3]);
  eq('split : la bande de février aussi', [bandOf('LR.PA', mc(400), deux)?.line[1], bandOf('LR.PA', mc(400))?.line[1]], [5.45, 10.9]);
  eq('split : cherché seulement pour un titre dessiné', [splitsFrom('ZZZ.PA'), splitsFrom('MC.PA')], [null, '2026-12-28']);
  eq('vidéo : le titre dessiné, sinon rien', [videoOf('SU.PA')?.date, videoOf('ZZZ.PA')], ['2026-12-18', null]);

  eq('alerte : atteinte par le plus haut du lendemain', reachedOn({ v: 10, up: true, d: '2026-01-01' }, [{ date: '2026-01-01', close: 9, high: 11, low: 8, volume: 1 }, { date: '2026-01-02', close: 9, high: 10, low: 8, volume: 1 }]), '2026-01-02');
  eq('alerte : pas encore atteinte', reachedOn({ v: 5, up: false, d: '2026-01-01' }, [{ date: '2026-01-02', close: 9, high: 10, low: 8, volume: 1 }]), null);
  const flat = Array.from({ length: 20 }, (_, i) => row(i, 100 - i * 2, 101 - i * 2, 97 - i * 2, 98 - i * 2)), hammer = [...flat, row(20, 60, 61.2, 50, 61), row(21, 61, 66, 60, 65)];
  eq('marteau repéré, puis confirmé', candleSigns(hammer).map((s) => [s.kind, outcome(hammer, s)]), [['marteau', 'confirmé']]);
  eq('nom des figures testées', ['triangle', 'top', 'cross'].map((id) => testName({ id, chip: id === 'triangle' ? 'Biseau montant : sorti par le haut' : '' } as Figure)), ['Biseau sorti par le haut', 'Double sommet', null]);
  eq('backtest : trop peu de cours', await testTitle(daily.slice(0, 300), () => true), null);
  eq('durées en mots', [span(3 * 864e5), span(300 * 864e5), span(800 * 864e5)], ['3 jours', '10 mois', '2 ans et 2 mois']);
  eq('après aujourd’hui : 8 ans de mois, jours ouvrés', [future('m', '2026-12-01').length, future('m', '2026-12-01')[0], future('j', '2026-12-24')[0], future('j', '2026-12-24')[1], future('s', '2026-12-23')[0]], [96, '2027-01-01', '2026-12-25', '2026-12-28', '2027-01-01']);
  const s = scaleOf(m); eq('position et date se répondent', Math.round(s.pos(s.time(4.5)) * 100) / 100, 4.5);
  const at = ['2026-12-22T08:00Z', '2026-12-22T08:30Z', '2026-12-22T09:00Z'].map((x) => Date.parse(x) / 1000);
  eq('heures de Yahoo : à l’heure de Paris, demi-heures réunies', parseHours({ chart: { result: [{ meta: { exchangeTimezoneName: 'Europe/Paris' }, timestamp: at, indicators: { quote: [{ open: [10, 11, 12], high: [12, 13, 14], low: [9, 8, 11], close: [11, 12, 13], volume: [1, 2, 3] }] } }] } }).points.map((p) => [p.date, p.open, p.high, p.low, p.close, p.volume]), [['2026-12-22T09:00', 10, 13, 8, 12, 3], ['2026-12-22T10:00', 12, 14, 11, 13, 3]]);
  const still: Candle[] = Array.from({ length: 1200 }, (_, k) => ({ date: new Date(1970, 0, k + 1).toISOString().slice(0, 10), open: 100, high: 100, low: 100, close: 100, volume: null }));
  const start = Date.now(); eq('cours qui ne bouge jamais : pas de canal, et vite', [longChannel(still), Date.now() - start < 1000], [null, true]);
  /* A floor at 50 tested three times, and a panic wick down to 42 closed at 52. */
  const panic: Row[] = Array.from({ length: 40 }, (_, k) => { const low = k % 10 === 5 ? 50 : 53; return [new Date(2023, k, 1, 12).toISOString().slice(0, 10), 54, 58, k === 20 ? 42 : low, 55, 1] as Row; });
  const quiet = calmLows(panic); eq('mèche d’excès : coupée au plus bas des autres mois', [quiet[20][3], quiet[15][3]], [53, 50]);
  eq('support posé sur une mèche d’excès : remonté sur les autres creux', offExcess({ lo: 43, hi: 51 }, panic, quiet, 57), { lo: 48.2, hi: 54.6 });
  eq('support sans excès : inchangé', offExcess({ lo: 49, hi: 52 }, panic, quiet, 57), { lo: 49, hi: 52 });
  const old = panic.map((x, i) => (i > 0 && i < 14 ? [x[0], 46, i === 7 ? 48 : 47, 45, 46, 1] as Row : x));
  eq('mèche d’excès sur un ancien sommet : zone laissée en place', offExcess({ lo: 43, hi: 51 }, old, calmLows(old), 57), { lo: 43, hi: 51 });
  eq('titre sans vidéo : le plus haut support vient des zones calculées sous le cours', d.floors().every((z) => (z.lo + z.hi) / 2 < d.last[4]), true);
  const noel = Date.parse('2026-12-25'); eq('vue par Tino : la vidéo et sa minute, rien après deux mois', [lastSeen('MC.PA', noel)?.url, lastSeen('MSFT', noel), lastSeen('ZZZ.PA', noel)], ['https://www.youtube.com/watch?v=cgTc-SoyquE&t=4120s', null, null]);
  const by = (symbol: string, name: string, isin?: string) => { const x = lastSeen(symbol, noel, undefined, { name, isin }); return x && [x.who, x.url?.split('t=')[1], x.about]; };
  eq('ETF vu par Tradosaure : le même indice, jamais une variante', [by('WPEA.PA', 'iShares MSCI World Swap PEA UCITS ETF'), by('CW8.PA', 'Amundi MSCI World Swap'), by('INS.PA', 'Amundi STOXX Europe 600 Insurance'), by('PUST.PA', 'Amundi PEA Nasdaq-100 UCITS ETF Acc'), by('X.PA', 'Mon ETF', 'IE0002XZSHO1')],
    [['Tradosaure', '24s', 'MSCI World'], ['Tradosaure', '24s', undefined], ['Tradosaure', '508s', undefined], ['Tradosaure', '208s', 'Nasdaq 100'], ['Tradosaure', '24s', 'MSCI World']]);
  eq('ETF : couvert en change, ESG, autre indice ou action : rien', [by('A.PA', 'iShares MSCI World EUR Hedged UCITS ETF'), by('B.PA', 'Amundi MSCI World ESG'), by('C.PA', 'Amundi CAC 40'), by('D.PA', 'Amundi Nasdaq-100 Daily (2x) Leveraged'), lastSeen('WPEA.PA', noel)], [null, null, null, null, null]);
  console.log(`graphique : ${ok} OK, ${ko} KO`); if (ko) process.exit(1);
})();
