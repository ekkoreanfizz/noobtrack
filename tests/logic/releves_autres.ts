// Relevé d'une banque inconnue : lu si le solde tombe juste, sinon modèle masqué. Opérations inventées, mises en page inventées.
import { readAnyStatement } from '@/statementAny';
import { looksLikeStatement, makeModel, maskText } from '@/statementMask';
import { StatementError, type TextPiece } from '@/statementImport';
import { handleBankModel } from '../../server/bankModel';

let failed = false;
const ok = (name: string, cond: boolean) => { if (!cond) failed = true; console.log(cond ? 'OK' : 'KO', name); };
type Cell = [x: number, str: string, x1?: number];
const R = (x1: number, s: string): Cell => [x1 - s.length * 4, s, x1];
const pg = (rows: Cell[][], page = 1): TextPiece[] => rows.flatMap((r, i) => r.map(([x, str, x1]) => ({ page, str, x, x1: x1 ?? x + str.length * 4, y: 800 - i * 14 })));
type Say = { day?: (d: string) => string; out?: (v: string) => Cell; in?: (v: string) => Cell };
const ops = (o: Say = {}): Cell[][] => {
  const day = o.day ?? ((d: string) => d), out = o.out ?? ((v: string) => R(450, v)), inn = o.in ?? ((v: string) => R(540, v));
  return [[[40, day('05.11')], [90, day('05.11')], [140, 'PAIEMENT CARTE EPICERIE 04.11'], out('45,30')], [[40, day('12.11')], [90, day('12.11')], [140, 'VIREMENT RECU SOCIETE'], inn('2 000,00')], [[150, 'SALAIRE NOVEMBRE']], [[40, day('28.11')], [90, day('28.11')], [140, 'PRELEVEMENT SEPA EDF'], out('1 250,10')]];
};
const head: Cell[] = [[40, 'Date'], [140, 'Libellé'], R(450, 'Débit'), R(540, 'Crédit')];
const sheet = (end = '1 704,60', o: Say = {}, year = '2026') => pg([[[40, 'COMPTE COURANT']], head, [[140, `Ancien solde créditeur au 31.10.${year}`], R(540, '1 000,00')], ...ops(o), [[140, 'Total des opérations'], R(450, '1 295,40'), R(540, '2 000,00')], [[140, `Nouveau solde créditeur au 30.11.${year}`], R(540, end)]]);
const sum = (p: TextPiece[]) => { const s = readAnyStatement(p); return s ? `${s.ops.length}|${s.ops.map((x) => x.amount).join('|')}|${s.ops.map((x) => x.date).join('|')}` : 'non lu'; };
const good = '3|-45.3|2000|-1250.1|2026-11-05|2026-11-12|2026-11-28';

ok('débit et crédit, dates sans année', sum(sheet()) === good);
const s = readAnyStatement(sheet())!;
ok('soldes, période et banque à nommer', s.opening === 1000 && s.closing === 1704.6 && s.from === '2026-10-31' && s.to === '2026-11-30' && s.bank === '' && s.balanced === true);
ok('noms et genres', s.ops.map((x) => `${x.kind}:${x.label}`).join('|') === 'carte:EPICERIE|virement:SOCIETE|prelevement:EDF');
ok('ligne du dessous gardée en détail', s.ops[1].detail === 'SALAIRE NOVEMBRE');
ok('un centime d’écart : non lu', sum(sheet('1 704,61')) === 'non lu');
ok('une opération effacée : non lu', sum(sheet().filter((p) => !/45,30/.test(p.str))) === 'non lu');
const signed: Say = { day: (d) => `${d.replace('.', '/')}/26`, out: (v) => R(540, `- ${v} €`), in: (v) => R(540, `+ ${v} €`) };
ok('une colonne de montants signés', sum(pg([[[40, 'Solde initial au 31/10/2026'], R(540, '1 000,00 €')], ...ops(signed), [[40, 'Solde final au 30/11/2026'], R(540, '1 704,60 €')]])) === good);
ok('crédit à gauche, débit à droite', sum(pg([[[40, 'Date'], R(450, 'Crédit'), R(540, 'Débit')], [[140, 'Ancien solde créditeur au 31.10.2026'], R(450, '1 000,00')], ...ops({ out: (v) => R(540, v), in: (v) => R(450, v) }), [[140, 'Nouveau solde créditeur au 30.11.2026'], R(450, '1 704,60')]])) === good);
ok('dates en lettres', sum(sheet('1 704,60', { day: (d) => `${d.slice(0, 2)} nov.` })) === good);
const run = ['954,70', '2 954,70', '', '1 704,60'];
ok('solde après chaque ligne', sum(pg([[[40, 'Date'], R(380, 'Débit'), R(450, 'Crédit'), R(540, 'Solde')], [[140, 'Solde précédent au 31/10/2026'], R(540, '1 000,00')], ...ops({ out: (v) => R(380, v), in: (v) => R(450, v) }).map((r, i): Cell[] => (run[i] ? [...r, R(540, run[i])] : r)), [[140, 'Solde final au 30/11/2026'], R(540, '1 704,60')]])) === good);
ok('soldes imprimés en haut seulement', sum(pg([[[40, 'Solde initial au 31/10/2026'], R(300, '1 000,00')], [[40, 'Solde final au 30/11/2026'], R(300, '1 704,60')], head, ...ops()])) === good);
// Une ligne « solde de tout compte » suivie du solde courant ressemble à un solde de début : tout est lu, ou rien.
const trap = (amount: string) => pg([[[40, 'Date'], R(380, 'Débit'), R(450, 'Crédit'), R(540, 'Solde')], [[140, 'Solde précédent au 31/10/2026'], R(540, '100,00')], [[40, '02/11'], [140, 'CARTE A'], R(380, amount), R(540, '90,00')],
  [[40, '03/11'], [140, 'REMBOURSEMENT SOLDE DE TOUT COMPTE'], R(450, '50,00'), R(540, '140,00')], [[40, '04/11'], [140, 'CARTE B'], R(380, '20,00'), R(540, '120,00')], [[40, '05/11'], [140, 'CARTE C'], R(380, '20,00'), R(540, '100,00')], [[140, 'Solde final au 30/11/2026'], R(540, '100,00')]]);
ok('« solde de tout compte » est une opération', readAnyStatement(trap('10,00'))?.ops.length === 4 && readAnyStatement(trap('11,00')) === null);
const pages = (first: string) => pg([head, [[140, 'Ancien solde au 31.10.2026'], R(540, '100,00')], [[40, '02.11'], [140, 'CARTE A'], R(450, first)], [[140, 'Solde à reporter'], R(540, '90,00')], [[40, '03.11'], [140, 'CARTE B'], R(450, '20,00')], [[140, 'Nouveau solde au 30.11.2026'], R(540, '70,00')]]);
ok('solde en bas de page : jamais la moitié d’un relevé', readAnyStatement(pages('10,00'))?.ops.length === 2 && readAnyStatement(pages('11,00')) === null);
ok('livret dans le même relevé : laissé de côté', readAnyStatement([...sheet(), ...pg([[[40, 'LIVRET A N° 1']], [[140, 'Ancien solde au 31.10.2026'], R(540, '5,00')], [[40, '03.11'], [140, 'VIR'], R(540, '5,00')], [[140, 'Nouveau solde au 30.11.2026'], R(540, '10,00')]], 2)])?.ops.length === 3);
ok('relevé à cheval sur deux années', readAnyStatement(pg([head, [[140, 'Ancien solde au 15.12.2026'], R(540, '100,00')], [[40, '28.12'], [140, 'CARTE A'], R(450, '10,00')], [[40, '03.01'], [140, 'CARTE B'], R(450, '20,00')], [[140, 'Nouveau solde au 15.01.2027'], R(540, '70,00')]]))?.ops.map((x) => x.date).join() === '2026-12-28,2027-01-03');
ok('aucune année imprimée : non lu', sum(sheet().map((p) => ({ ...p, str: p.str.replace('.2026', '') }))) === 'non lu');
const livret = sheet().map((p) => ({ ...p, str: p.str.replace('COMPTE COURANT', 'LIVRET A') }));
ok('livret refusé', (() => { try { readAnyStatement(livret); return false; } catch (e) { return e instanceof StatementError && /livret/.test(e.message); } })());
const moved = readAnyStatement(sheet().map((p) => ({ ...p, str: p.str.replace('VIREMENT RECU SOCIETE', 'VIREMENT RECU LIVRET A') })));
ok('compte courant qui reçoit un virement d’un livret : lu', moved?.ops.length === 3);

ok('modèle : mots d’en-tête gardés, le reste masqué', maskText('Nouveau solde créditeur au 30.11.2026 Mme Élodie Nuñez FR76 3000') === 'Nouveau solde créditeur au 00.00.0000 XXX XXXXXX XXXXX XX00 0000');
ok('modèle : lettres accentuées en deux signes et autres alphabets', maskText('E\u0301lodie Жанна ٣') === 'XXXXXXX XXXXX 0');
ok('un document quelconque n’est pas proposé à l’envoi', !looksLikeStatement(pg([[[40, 'Facture 12,50']]])) && looksLikeStatement(sheet()));
void (async () => {
  const m = (await makeModel(sheet('1 704,61')))!;
  const text = await new Response(new Blob([Uint8Array.from(atob(m.packed), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  ok('ce qui part est ce qui est montré', text === m.pieces.map((p) => `${p.page}|${p.x}|${p.x1}|${p.y}|${p.str}`).join('\n') && !/EPICERIE|SOCIETE|[1-9]{2},\d\d/.test(m.pieces.map((p) => p.str).join(' ')));
  // Sans rien envoyer : fetch est remplacé.
  const real = globalThis.fetch; const sent: string[] = [];
  let page = 'Your response has been recorded.';
  globalThis.fetch = (async (_u: unknown, i?: RequestInit) => { sent.push(String(i?.body)); return new Response(page); }) as typeof fetch;
  const a = await handleBankModel({ bank: 'Banque Inventée', model: m.packed, autre: 'x' });
  ok('envoi : banque et modèle, rien d’autre', (a.json as { ok: boolean }).ok && [...new URLSearchParams(sent[0]).keys()].join() === 'entry.38083059,entry.307495762');
  page = 'Sign in'; ok('formulaire fermé : échec annoncé', !((await handleBankModel({ bank: 'B', model: m.packed })).json as { ok: boolean }).ok);
  const n = sent.length;
  ok('texte en clair, sans banque ou trop long : refusé sans envoi', (await handleBankModel({ bank: 'B', model: 'VIR SALAIRE' })).status === 400 && (await handleBankModel({ bank: ' ', model: m.packed })).status === 400 && (await handleBankModel({ bank: 'B', model: 'H4sI'.padEnd(16_000, 'A') })).status === 400 && sent.length === n);
  globalThis.fetch = real;
  if (failed) process.exitCode = 1;
})();
