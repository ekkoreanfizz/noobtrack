import { readFileSync } from 'node:fs';
import { parseCalendar } from '../../server/agenda';
import { buildAgenda, bySector, byWeek, filterAgenda, followedOf, inDays, mondayOf, validOfficial, type Official } from '@/agenda';
import { BIG } from '@/agendaCompanies';
import { SECTORS } from '@/sectorFunds';
import { SECTORS as APP_SECTORS } from '@/exposure';

// Agenda : dates de résultats (Yahoo), dates officielles, titres de l'utilisateur.
let ok = 0, ko = 0;
const eq = (label: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log(`OK  ${label}`); } else { ko++; console.log(`KO  ${label}\n    attendu ${JSON.stringify(want)}\n    obtenu  ${JSON.stringify(got)}`); } };

const rec = (ticker: string, type = 'TNS', est = false) => ({ ticker, dateIsEstimate: est, startDateTimeType: type });
const yahoo = { finance: { result: { earnings: [
  { timestampString: '2027-04-13', records: [rec('JPM', 'BMO')] },
  { timestampString: '2027-01-14', records: [rec('JPM', 'BMO'), rec('EST', 'BMO', true), { ticker: 'SAIT' }] },
  { timestampString: '2027-01-21', records: [rec('NFLX', 'AMC'), rec('SAN.PA')] }] } } };
const res = parseCalendar(yahoo)!;
eq('Yahoo : première date de chaque titre, sans les estimations', res, [{ ticker: 'JPM', date: '2027-01-14', when: 'before' }, { ticker: 'NFLX', date: '2027-01-21', when: 'after' }, { ticker: 'SAN.PA', date: '2027-01-21', when: null }]);
eq('Yahoo : aucune date', parseCalendar({ finance: { result: { earnings: [] } } }), []);
eq('Yahoo : réponse inconnue', [parseCalendar({ finance: { result: null } }), parseCalendar(null)], [null, null]);

const file = JSON.parse(readFileSync('agenda.json', 'utf8')) as Official;
eq('agenda.json lisible en entier', validOfficial(file)!.events.length, file.events.length);
eq('agenda.json : jours ouvrés', file.events.filter((e) => [0, 6].includes(new Date(`${e.date}T12:00:00Z`).getUTCDay())), []);
eq('agenda.json : la Fed un mercredi, la BCE un jeudi', [...new Set(file.events.filter((e) => e.kind === 'taux').map((e) => `${e.name} ${new Date(`${e.date}T12:00:00Z`).getUTCDay()}`))].sort(), ['Taux de la BCE 4', 'Taux de la Fed 3']);
eq('fichier abîmé refusé', [validOfficial({}), validOfficial({ updated: 'x', events: [] }), validOfficial(null)], [null, null, null]);

eq('secteurs de la liste connus', BIG.filter((c) => !SECTORS[c.sector!]), []);
eq('pas deux fois le même titre', new Set(BIG.map((c) => c.ticker)).size, BIG.length);
eq('les 11 secteurs de l’appli', Object.keys(SECTORS).filter((s) => !(APP_SECTORS as readonly string[]).includes(s)), []);

const own = followedOf([
  { ticker: 'san.pa', name: 'Sanofi', sector: 'Santé', tie: 'mine' }, { ticker: 'BESI.AS', name: 'BESI', sector: 'Technologie', tie: 'mine' },
  { ticker: 'NOVO-B.CO', name: 'Novo Nordisk A/S', tie: 'watch' }, { ticker: 'XYZ.PA', name: 'Xyz', sector: 'Inconnu', tie: 'watch' }]);
const f = (t: string) => own.find((c) => c.ticker === t);
eq('un géant détenu', [f('SAN.PA')!.tie, f('SAN.PA')!.sector], ['mine', 'Santé']);
eq('un titre hors liste', f('BESI.AS'), { ticker: 'BESI.AS', name: 'BESI', sector: 'Technologie', tie: 'mine' });
eq('même entreprise sur une autre place : une seule fois', [f('NVO'), f('NOVO-B.CO')], [undefined, { ticker: 'NOVO-B.CO', name: 'Novo Nordisk', sector: 'Santé', tie: 'watch' }]);
eq('secteur inconnu : sans secteur', f('XYZ.PA')!.sector, null);

const off: Official = { updated: '2026-12-24', events: [{ date: '2027-01-13', kind: 'eco', name: 'E', when: '' }, { date: '2027-01-21', kind: 'taux', name: 'T', when: '' }, { date: '2027-01-01', kind: 'eco', name: 'Passé', when: '' }], results: [{ ticker: 'MC.PA', date: '2027-01-26', when: null }] };
const a = buildAgenda(off, res, own, '2027-01-13');
eq('ordre : jour, taux d’abord, puis tes titres', a.events.map((e) => e.name), ['E', 'JPMorgan', 'T', 'Sanofi', 'Netflix', 'LVMH']);
eq('moment des résultats', a.events.filter((e) => e.when).map((e) => e.when), ['avant l’ouverture de Wall Street', 'après la clôture de Wall Street']);
eq('le jour même reste, la veille part', [buildAgenda(off, res, own, '2027-01-14').events[0].name, buildAgenda(off, res, own, '2027-01-15').events[0].name], ['JPMorgan', 'T']);
eq('sans date : pas ceux qui en ont une', [a.undated!.some((c) => c.ticker === 'MC.PA'), a.undated!.some((c) => c.ticker === 'BESI.AS')], [false, true]);
eq('Yahoo pas lu : rien n’est dit « sans date »', buildAgenda(off, null, own, '2027-01-13').undated, null);
eq('filtres', [filterAgenda(a.events, 'eco').length, filterAgenda(a.events, 'resultats').length, filterAgenda(a.events, 'miens').length], [2, 4, 1]);
eq('semaines', byWeek(a.events).map((w) => [w.monday, w.days.length]), [['2027-01-11', 2], ['2027-01-18', 1], ['2027-01-25', 1]]);
eq('lundi d’un dimanche', mondayOf('2027-01-17'), '2027-01-11');
eq('secteurs : le premier à publier d’abord', bySector(a.events, a.undated).slice(0, 2).map((s) => s.sector), ['Finance', 'Santé']);
eq('délais', [inDays('2027-01-13', '2027-01-13'), inDays('2027-01-14', '2027-01-13'), inDays('2027-04-13', '2027-01-13')], ['aujourd’hui', 'demain', 'dans 90 jours']);
console.log(`Agenda : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
