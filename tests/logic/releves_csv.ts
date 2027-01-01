// Opérations téléchargées en CSV sur le site des banques, et doublons avec le relevé PDF. Colonnes décrites par des outils publics, opérations inventées.
import { opKey, proposeCategory, StatementError, type Statement } from '@/statementImport';
import { csvRows, decodeCsv, parseCsvStatement } from '@/statementCsv';
import { findKnown } from '@/statementKnown';
import type { RealOp } from '@/types';

let failed = false;
const ok = (name: string, cond: boolean) => { if (!cond) failed = true; console.log(cond ? 'OK' : 'KO', name); };
const refused = (t: string) => { try { parseCsvStatement(t); return ''; } catch (e) { return e instanceof StatementError ? e.message : `erreur ${String(e)}`; } };
const saved = (st: Statement): RealOp[] => st.ops.map((o, i) => ({ id: `${st.file}${i}`, date: o.date, label: o.label, raw: o.raw, amount: o.amount, category: 'Courses', key: opKey(o), bank: st.bank, ...(st.file ? { file: st.file } : {}) }));
const brief = (s: Statement) => s.ops.map((o) => `${o.date} ${o.amount} ${o.label}`).join('|');

const BH = '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage\r\n';
const line = (d: string, t: string, cat: string, a: string, account = 'Perso') => `${d};${d};"${t}";"X";"${cat}";"Y";${a};;00000000000;${account};1526.79;Non\r\n`;
const bourso = parseCsvStatement(`\ufeff${BH}${line('2027-01-06', 'CARTE 05/01/27 CARREFOUR CB*0001', 'Alimentation', '-29,99')}${line('2027-01-05', 'VIR INST SOCIETE FICTIVE', 'Salaire fixe', '"2\u00a0500,00"')}${line('2027-01-04', 'VIR DEPUIS PERSO', 'Mouvements', '100,00', '"LIVRET A"')}`);
ok('BoursoBank : montant = premier « Solde », du plus ancien au plus récent', brief(bourso) === '2027-01-05 2500 SOCIETE FICTIVE|2027-01-06 -29.99 CARREFOUR');
ok('BoursoBank : livret laissé de côté, pas de solde à vérifier', bourso.savings === 1 && bourso.balanced === null);
ok('BoursoBank : salaire reconnu par la catégorie de la banque', proposeCategory(bourso.ops[0]) === 'Revenu');
const old = parseCsvStatement('dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance\n2026-12-02;2026-12-02;"CARTE 01/12/26 CARREFOUR CB*0001";A;B;c;-54,20;;000;"BOURSORAMA BANQUE";370.00\n');
ok('BoursoBank : ancien modèle de fichier', brief(old) === '2026-12-02 -54.2 CARREFOUR');

/* Solde de BoursoBank : celui du compte à la fin de la date de valeur. */
const bl = (d: string, v: string, a: string, s: string, n = '00000000000') => `${d};${v};"CARTE 01/01/27 X CB*0001";X;Y;Z;${a};;${n};Perso;${s};Non\r\n`;
const week = (s7 = '70.5', n?: string) => parseCsvStatement(BH + bl('2027-01-07', '2027-01-07', '-20,00', s7) + bl('2027-01-07', '2027-01-06', '0,50', '90') + bl('2027-01-05', '2027-01-05', '-10,00', '90', n));
ok('BoursoBank : solde vérifié jour par jour', week().balanced === true && week().opening === 100 && week().closing === 70.5);
ok('BoursoBank : solde qui ne suit pas, ou deux comptes : non vérifié', week('71.5').balanced === null && week('70.5', '11111111111').balanced === null);

/* Catégories de la banque. */
const cat = (t: string, c: string, a: string, learned = {}) => proposeCategory(parseCsvStatement(BH + line('2027-01-05', t, c, a)).ops[0], learned);
const shop = 'CARTE 04/01/27 ENSEIGNE INVENTEE CB*0001';
ok('catégorie de la banque reprise si elle a un équivalent', cat(shop, 'Vêtements et accessoires', '-5,00') === 'Vêtements' && cat(shop, 'Restaurants, bars, discothèques…', '-5,00') === 'Restaurants');
ok('sans équivalent clair : à classer', ['Non catégorisé', 'Vie Quotidienne - Autres', 'Tabac'].every((c) => cat(shop, c, '-5,00') === 'À classer'));
ok('choix d’Aubin, puis commerçant connu, avant la banque', cat(shop, 'Alimentation', '-5,00', { 'ENSEIGNE INVENTEE': 'Cadeaux' }) === 'Cadeaux' && cat('CARTE 04/01/27 FNAC CB*0001', 'Alimentation', '-5,00') === 'Shopping');
ok('argent reçu et virement : jamais devinés', cat('REMISE', 'Alimentation', '5,00') === 'À classer' && cat('VIR SEPA X', 'Loyer', '-5,00') === 'Virement (exclu)');

const CH = 'Date de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur;Pointage operation\r\n';
const cafe = '20/11/2026;CAFE;CB CAFÉ DU COIN FACT 191126;;;Carte bancaire;Alimentation;Restaurant;-3,50;;19/11/2026;20/11/2026;0\r\n';
const ceText = `${CH}28/11/2026;SOCIETE;VIR SEPA SOCIETE FICTIVE;R1;SALAIRE NOV-;Virement recu;A;B;;+2000,00;28/11/2026;28/11/2026;0\r\n${cafe}${cafe}`;
const ce = parseCsvStatement(decodeCsv(Uint8Array.from(ceText, (c) => c.charCodeAt(0))));
ok('Caisse d’Epargne : encodage Windows, date du relevé, noms nettoyés', ce.bank === 'Caisse d’Epargne' && brief(ce) === '2026-11-20 -3.5 CAFÉ DU COIN|2026-11-20 -3.5 CAFÉ DU COIN|2026-11-28 2000 SOCIETE FICTIVE');
ok('Caisse d’Epargne : salaire reconnu', proposeCategory(ce.ops[2]) === 'Revenu');

ok('Caisse d’Epargne : sous-catégorie reprise', proposeCategory(ce.ops[0]) === 'Restaurants');

const FH = 'Date opération;Date valeur;libellé;Débit;Crédit;\r\n';
const fo = parseCsvStatement(`${FH}13/12/2026;13/12/2026;CARTE 12/12 FNAC FICTIVE;-6,4;\r\n30/11/2026;30/11/2026;VIR ORGANISME;; 45;\r\n`);
ok('Fortuneo : débit négatif, crédit positif, décimales courtes', fo.bank === 'Fortuneo' && brief(fo) === '2026-11-30 45 ORGANISME|2026-12-13 -6.4 FNAC FICTIVE');

ok('ligne illisible : tout le fichier est refusé', /Ligne 3/.test(refused(`${FH}13/12/2026;13/12/2026;A;-6,4;;\n31/02/2026;13/12/2026;B;-6,4;;\n`)) && /Ligne 2/.test(refused(`${FH}13/12/2026;13/12/2026;A;-6.40;;\n`)));
ok('fichier d’une autre banque ou vide : message clair', /reconnaît pas/.test(refused('Date;Libelle;Montant\n01/01/2027;A;1')) && /Aucune/.test(refused(FH)) && /épargne/.test(refused(BH + line('2027-01-04', 'A', 'B', '1,00', '"LIVRET A"'))));
ok('guillemets, point-virgule et retour à la ligne dans une case', JSON.stringify(csvRows('a;"b;""c""\nd"\n')) === '[["a","b;\\"c\\"\\nd"]]');

/* ── Doublons ── */
const pdf: Statement = { ...ce, file: undefined, ops: ce.ops.map((o) => ({ ...o, raw: o.raw.replace('CAFÉ', 'CAFE') })) };
ok('même fichier deux fois : rien de nouveau', findKnown(ce, saved(ce)).join() === 'same,same,same');
ok('fichier puis relevé PDF, accents différents : rien de nouveau', findKnown(pdf, saved(ce)).join() === 'alike,alike,same');
ok('deuxième café du même jour arrivé après : ajouté', findKnown(ce, saved({ ...ce, ops: [ce.ops[0], ce.ops[2]] })).join() === 'same,,same');
const later = (date: string, raw: string): Statement => ({ ...ce, file: undefined, ops: [{ ...ce.ops[0], date, raw }] });
const one = saved({ ...ce, ops: [ce.ops[0]] });
ok('date décalée de 2 jours : même nom reconnu, autre nom ajouté', findKnown(later('2026-11-22', 'CB CAFE DU COIN'), one)[0] === 'alike' && findKnown(later('2026-11-22', 'CB BOULANGERIE'), one)[0] === null);
ok('même achat dans deux banques : gardé', findKnown({ ...ce, bank: 'Fortuneo' }, saved(ce)).join() === ',,');
ok('anciens imports sans banque = BoursoBank', findKnown(old, saved(old).map(({ bank: _b, file: _f, ...o }) => o))[0] === 'same');
if (failed) process.exit(1);
