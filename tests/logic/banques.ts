import { addOps, appOf, codeIn, daysLeft, findBanks, isDue, isOver, keyBytes, makePass, notSeen, RETURN_URL, shownName, toOps, type Bank, type BankLink } from '@/bankLink';
import { defaultYearState } from '@/defaults';
import { opKey } from '@/statementImport';
import type { RealOp } from '@/types';
import { handleBanks, operation } from '../../server/banks';
import { createVerify, generateKeyPairSync } from 'node:crypto';

/** Lecture automatique des banques (bankLink.ts, server/banks.ts). Toutes les opérations sont inventées. */
let ko = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) ko++; console.log(`${ok ? 'OK ' : 'KO '} ${name}${ok ? '' : `\n    attendu ${JSON.stringify(want)}\n    obtenu  ${JSON.stringify(got)}`}`); };
const code = (fn: () => unknown) => { try { fn(); return 'accepté'; } catch (e) { return (e as { code?: string }).code; } };

async function main() {
  // La clé et le laissez-passer.
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const app = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', now = Date.UTC(2026, 11, 25, 17);
  for (const type of ['pkcs8', 'pkcs1'] as const) {
    const pass = await makePass(app, privateKey.export({ type, format: 'pem' }).toString(), now), [h, b, s] = pass.split('.');
    eq(`signature juste (${type})`, createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, s, 'base64url'), true);
    eq(`contenu (${type})`, [JSON.parse(Buffer.from(h, 'base64url').toString()), JSON.parse(Buffer.from(b, 'base64url').toString())],
      [{ typ: 'JWT', alg: 'RS256', kid: app }, { iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now / 1000 - 30, exp: now / 1000 + 570 }]);
  }
  eq('une clé publique est refusée', keyBytes(publicKey.export({ type: 'spki', format: 'pem' }).toString()), null);
  eq('numéro lu dans le nom du fichier', [appOf(`${app}.pem`), appOf(`${app.toUpperCase()} (1).pem`), appOf('cle.pem')], [app, app, null]);

  // Recherche.
  const all: Bank[] = ['Crédit Mutuel de Bretagne', 'Boursorama Banque', 'Crédit Mutuel', "Caisse d'Epargne Ile De France", 'Crédit Municipal', 'Fortuneo', 'CIC'].map((name) => ({ name, recent: false, days: 180 }));
  const names = (q: string) => findBanks(all, q).map((x) => shownName(x.name));
  eq('recherche', [names('credit mut'), names('bourso'), names('boursorama'), names('epargne'), names("caisse d'épargne ile"), names('fortunéo'), names(''), names('zzz')],
    [['Crédit Mutuel', 'Crédit Mutuel de Bretagne'], ['BoursoBank'], ['BoursoBank'], ["Caisse d'Epargne Ile De France"], ["Caisse d'Epargne Ile De France"], ['Fortuneo'], [], []]);

  // L'adresse collée.
  const ok = `${RETURN_URL}?state=s1&code=abc`;
  eq('adresse juste', codeIn(` ${ok}\n`, 's1'), 'abc');
  eq('adresses refusées', [code(() => codeIn(ok, 's2')), code(() => codeIn('https://exemple.fr/?state=s1&code=abc', 's1')), code(() => codeIn('abc', 's1')), code(() => codeIn(`${RETURN_URL}?state=s1&error=access_denied`, 's1'))], ['AUTRE_DEMANDE', 'ADRESSE_COLLEE', 'ADRESSE_COLLEE', 'REFUS']);

  // Les opérations.
  const t = (date: string, amount: string, text: string, more = {}) => operation({ status: 'BOOK', credit_debit_indicator: 'DBIT', booking_date: date, transaction_amount: { amount, currency: 'EUR' }, remittance_information: [text], ...more });
  const read = [t('2026-12-20', '12.50', 'CARTE 19/12/26 BOULANGERIE TEST CB*1234'), t('2026-12-21', '1500.10', 'VIR SALAIRE EXEMPLE SA', { credit_debit_indicator: 'CRDT' }), t('2026-12-22', '9.99', 'CARTE EN ATTENTE', { status: 'PDNG' }), t('2026-12-22', '40', 'VIREMENT VERS LIVRET')];
  const ops = toOps(read);
  eq('montants, sens et noms ; une opération en attente attend', ops.map((x) => [x.op.date, x.op.amount, x.op.label, x.op.kind]), [['2026-12-20', -12.5, 'BOULANGERIE TEST', 'carte'], ['2026-12-21', 1500.1, 'SALAIRE EXEMPLE SA', 'virement'], ['2026-12-22', -40, 'VIREMENT VERS LIVRET', 'virement']]);
  eq('une ligne illisible refuse tout', [code(() => toOps([...read, t('2026-12-23', 'douze', 'X')])), code(() => toOps([t('', '1', 'X')])), code(() => toOps([t('2026-12-23', '1', 'X', { transaction_amount: { amount: '1', currency: 'USD' } })]))], ['ILLISIBLE', 'ILLISIBLE', 'ILLISIBLE']);

  // Dans le budget, sans doublon.
  const base = defaultYearState(2026), one = addOps(base, 'Boursorama Banque', ops.map((x) => x.op));
  eq('ajoutées et classées', one.state.realOps!.map((o) => [o.label, o.category, o.bank, o.file]), [['BOULANGERIE TEST', 'Restaurants', 'Boursobank', 'lien'], ['SALAIRE EXEMPLE SA', 'Revenu', 'Boursobank', 'lien'], ['VIREMENT VERS LIVRET', 'Virement (exclu)', 'Boursobank', 'lien']]);
  eq('relues : rien de nouveau', addOps(one.state, 'Boursorama Banque', ops.map((x) => x.op)).added, 0);
  const pdf: RealOp = { id: 'p', date: '2026-12-19', label: 'BOULANGERIE TEST', raw: 'CARTE 19/12/26 BOULANGERIE TEST 75 CB*1234', amount: -12.5, category: 'Courses', key: 'autre' };
  eq('déjà là par le relevé PDF', addOps({ ...base, realOps: [pdf] }, 'Boursorama Banque', ops.map((x) => x.op)).added, 2);
  eq('même opération dans une autre banque : gardée', addOps({ ...base, realOps: [{ ...pdf, bank: 'Fortuneo' }] }, 'Boursorama Banque', ops.map((x) => x.op)).added, 3);
  const twice = toOps([read[0], read[0]]), seen = [`2026-12-20|hash|${opKey(ops[0].op)}`];
  eq('deux cafés identiques : un lu avant, un nouveau', [notSeen('hash', twice, seen).length, notSeen('hash', twice, [...seen, ...seen]).length, notSeen('autre', twice, seen).length], [1, 0, 2]);

  // Quand lire.
  const l: BankLink = { name: 'X', session: 's', until: new Date(now + 20 * 86_400_000).toISOString(), accounts: [], seen: [] }, h = 3_600_000;
  eq('toutes les 6 h au plus, même après un échec', [isDue(l, now), isDue({ ...l, last: { at: now - 5 * h, added: 0 } }, now), isDue({ ...l, last: { at: now - 7 * h, added: 0 } }, now), isDue({ ...l, last: { at: now - 7 * h, added: 0 }, failed: { at: now - h, code: 'RESEAU' } }, now)], [true, false, true, false]);
  eq('accord terminé : plus de lecture', [daysLeft(l, now), isOver(l, now), isOver(l, now + 21 * 86_400_000), isOver({ ...l, failed: { at: 1, code: 'REVOKED_SESSION' } }, now), isDue(l, now + 21 * 86_400_000)], [20, false, true, true, false]);

  // Le serveur ne fait que ce qui est prévu.
  eq('demandes refusées', (await Promise.all([{ action: 'payments', pass: 'a.b.c' }, { action: 'constructor', pass: 'a.b.c' }, { action: 'appli' }, null].map(handleBanks))).map((r) => r.status), [400, 400, 400, 400]);
  eq('numéro de compte ou de session détourné', (await Promise.all([{ action: 'operations', pass: 'a.b.c', uid: '../payments', from: '2026-12-01' }, { action: 'couper', pass: 'a.b.c', session: '../x' }].map(handleBanks))).map((r) => r.json), [{ error: 'DEMANDE' }, { error: 'DEMANDE' }]);
  if (ko) process.exit(1);
}
void main();
