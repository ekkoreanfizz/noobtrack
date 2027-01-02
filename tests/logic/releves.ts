// Relevés de banque : BoursoBank et Caisse d'Epargne. Opérations inventées, placées comme dans les PDF.
import { answerSent, realMonth, sentToAsk } from '@/budgetReal';
import { defaultYearState } from '@/defaults';
import { opKey, proposeCategory, StatementError, type TextPiece } from '@/statementImport';
import { parseStatement } from '@/statementBanks';
import type { AppState, RealOp } from '@/types';

let failed = false;
const ok = (name: string, cond: boolean) => { if (!cond) failed = true; console.log(cond ? 'OK' : 'KO', name); };
const refused = (p: TextPiece[]) => { try { parseStatement(p); return ''; } catch (e) { return e instanceof StatementError ? e.message : `erreur ${String(e)}`; } };
const at = (page: number, y: number, ...cells: [x: number, str: string, x1?: number][]): TextPiece[] => cells.map(([x, str, x1]) => ({ page, y, x, x1: x1 ?? x + str.length * 4.5, str }));

/* ── Caisse d'Epargne ── */
type Op = [date: string, text: string, amount: string, ...details: string[]];
const solde = (page: number, y: number, d: string, amount: string, kind = 'CREDITEUR') => at(page, y, [51, 'SOLDE'], [81, kind], [130, 'AU'], [143, d.slice(0, 2)], [152, '/'], [154, d.slice(3, 5)], [163, '/'], [165, d.slice(6, 8)], [174, d.slice(8)], [515, amount[0]], [521, amount.slice(1)]);
const heads = (page: number, y: number) => [...at(page, y, [61, 'DATE'], [124, 'DATE DE'], [512, 'MONTANT']), ...at(page, y - 3, [184, 'DETAIL DES OPERATIONS']), ...at(page, y - 7, [45, "D'OPERATION"], [125, 'VALEUR'], [520, 'EN'], [535, 'EUR'])];
function lines(page: number, y: number, ops: Op[]): TextPiece[] {
  const out: TextPiece[] = [];
  for (const [d, text, a, ...more] of ops) {
    out.push(...at(page, y, [54, d], [122, d], [184, text], [515, a[0]], [521, a.slice(1)])); y -= 9;
    for (const m of more) { out.push(...at(page, y, [184, m])); y -= 9; }
    y -= 4;
  }
  return out;
}
const top = [...at(1, 557, [43, 'Votre relevé de comptes N°'], [254, '12'], [285, 'au'], [309, '01/12/2026']), ...at(1, 491, [43, 'COMPTE DE DEPOT'], [241, 'N°'], [252, '00000 00000 00000000000'], [379, 'Solde au 01/12/2026'], [521, '+'], [528, '2 431,15']),
  ...at(1, 434, [43, 'DETAIL DE VOS OPERATIONS']), ...at(1, 408, [43, 'COMPTE DE DEPOT'], [132, '- N°'], [150, '00000000000']), ...at(1, 48, [28, 'Caisse'], [48, "d'Epargne"], [77, 'et'])];
const A: Op[] = [['03/11/2026', 'VIR SEPA SOCIETE FICTIVE', '+2 000,00', 'SALAIRE OCTOBRE', '-Réf. donneur d’ordre : X'], ['04/11/2026', 'CB CARREFOUR 12 FACT 031126', '-54,20'], ['04/11/2026', 'CB CAFE DU COIN FACT 031126', '-1,50'], ['04/11/2026', 'CB CAFE DU COIN FACT 031126', '-1,50']];
const B: Op[] = [['05/11/2026', 'VIR SEPA AGENCE FICTIVE', '-650,00', 'LOYER NOVEMBRE'], ['10/11/2026', 'PRLV EDF', '-81,00', '-Réf. du mandat : X1'], ['17/11/2026', '* OFFRE FICTIVE', '-10,90'], ['01/12/2026', 'VIR INST MOI', '-100,00']];
const ce = (end = '+2 100,90', kind = 'CREDITEUR') => [...top, ...heads(1, 394), ...solde(1, 372, '02/11/2026', '+1 000,00'), ...lines(1, 360, A),
  ...heads(2, 730), ...at(2, 720, [184, 'COMPTE DE DEPOT'], [264, 'N°'], [275, '00000000000'], [375, '(suite)']), ...lines(2, 710, B), ...at(2, 300, [184, 'FRAIS BANCAIRES ET COTISATIONS POUR UN TOTAL DE'], [410, '-10,90'], [430, '€']), ...solde(2, 285, '01/12/2026', end, kind)];
const livret = [...at(2, 260, [43, 'LIVRET A EN CPTE'], [132, '- N°'], [150, '00000000001']), ...solde(2, 240, '02/11/2026', '+500,00'), ...lines(2, 228, [['01/12/2026', 'VIR DE MOI', '+100,00']]), ...solde(2, 200, '01/12/2026', '+600,00')];

const s = parseStatement(ce());
ok('Caisse d’Epargne : 8 opérations sur deux pages, solde juste', s.ops.length === 8 && s.balanced && s.opening === 1000 && s.closing === 2100.9);
ok('Caisse d’Epargne : période', s.from === '2026-11-02' && s.to === '2026-12-01');
ok('Caisse d’Epargne : noms nettoyés', s.ops.map((o) => o.label).join('|') === 'SOCIETE FICTIVE|CARREFOUR|CAFE DU COIN|CAFE DU COIN|AGENCE FICTIVE|EDF|OFFRE FICTIVE|MOI');
ok('Caisse d’Epargne : genres', s.ops.map((o) => o.kind).join() === 'virement,carte,carte,carte,virement,prelevement,autre,virement');
ok('salaire lu sur la deuxième ligne', proposeCategory(s.ops[0]) === 'Revenu' && proposeCategory(s.ops[4]) === 'Virement (exclu)' && proposeCategory(s.ops[1]) === 'Courses');
ok('solde qui ne tombe pas juste : refusé', !parseStatement(ce('+2 100,91')).balanced);
ok('solde débiteur lu en négatif', parseStatement(ce('-2 100,90', 'DEBITEUR')).closing === -2100.9);
ok('le livret du même relevé est laissé de côté', parseStatement([...ce(), ...livret]).ops.length === 8 && parseStatement([...ce(), ...livret]).balanced);
ok('solde de fin absent : refusé', /Soldes/.test(refused(ce().filter((p) => !(p.page === 2 && p.y === 285)))));
ok('autre banque : message clair', /relevé PDF de ton compte courant/.test(refused(at(1, 700, [40, 'Banque Inconnue']))));

/* ── BoursoBank ── */
function bourso(o: { glued?: boolean; title?: string } = {}): TextPiece[] {
  const op = (y: number, d: string, t: string, a: string, credit = false) => [...(o.glued ? at(1, y, [46, `${d} ${t}`]) : at(1, y, [46, d], [95, t])), ...at(1, y, [375, d], [credit ? 510 : 445, a, credit ? 546 : 480])];
  return [...at(1, 800, [320, o.title ?? 'Extrait de votre compte en EUR']), ...at(1, 780, [322, 'BOURSOBANK']), ...at(1, 720, [46, '31/12/2026'], [293, 'du 01/12/2026 au 31/12/2026'], [426, '300,00', 450]), ...at(1, 700, [378, 'MOUVEMENTS EN EUR']),
    ...at(1, 680, [95, 'Libellé'], [381, 'Valeur'], [442, 'Débit', 463], [506, 'Crédit', 533]), ...at(1, 660, [300, 'SOLDE AU :'], [375, '30/11/2026'], [510, '1.000,00', 546]),
    ...op(640, '02/12/2026', 'VIR SEPA SOCIETE FICTIVE', '2.000,00', true), ...at(1, 629, [112, 'Salaire novembre']), ...op(610, '03/12/2026', 'CARTE 02/12/26 CARREFOUR CB*0001', '54,20'),
    ...at(1, 300, [145, 'Nouveau solde en EUR :']), ...at(1, 299.6, [510, '2.945,80', 546])];
}
const b = parseStatement(bourso()), g = parseStatement(bourso({ glued: true }));
ok('BoursoBank : solde juste, bandeau du haut pas pris pour une opération', b.balanced && b.ops.length === 2);
ok('BoursoBank : date et texte collés, mêmes opérations', g.balanced && g.ops.map(opKey).join() === b.ops.map(opKey).join());
ok('BoursoBank : salaire lu sur la deuxième ligne', proposeCategory(b.ops[0]) === 'Revenu');
ok('livret et PEA refusés', /livret/.test(refused(bourso({ title: "Compte d'épargne : LIVRET A" }))) && /PEA/.test(refused(bourso({ title: 'Compte à vue P.E.A.' }))));

/* ── « C'est une dépense ? » ── */
const st: AppState = { ...defaultYearState(2026), realOps: s.ops.map((o, i): RealOp => ({ id: String(i), date: o.date, label: o.label, raw: o.raw, amount: o.amount, category: proposeCategory(o), key: opKey(o) })) };
const today = new Date(2026, 11, 31), spent = (x: AppState) => +realMonth(x, 2026, 10, today)!.spent.toFixed(2);
const ask = sentToAsk(st, '2026-11')!;
ok('le virement envoyé est demandé', ask.label === 'AGENCE FICTIVE' && ask.amount === 650 && spent(st) === 149.1);
const yes = answerSent(st, ask.label, 'Loyer'), no = answerSent(st, ask.label, 'Virement (exclu)');
ok('oui : compté, retenu, plus demandé', spent(yes) === 799.1 && sentToAsk(yes, '2026-11') === null && proposeCategory(s.ops[4], yes.merchantRules) === 'Loyer');
ok('non : hors dépenses, plus demandé', spent(no) === 149.1 && sentToAsk(no, '2026-11') === null);
if (failed) process.exit(1);
