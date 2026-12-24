import { isSealed, newRescueKey, newVault, open, openWithHello, openWithPassword, openWithRescue, randomBytes, seal, wrapHello, wrapPassword } from '@/vault/crypto';
import { passwordProblem } from '@/vault/password';
import { asText } from '@/vault/session';

// Mot de passe : ce qui est chiffré se rouvre avec le mot de passe, la clé de secours ou Windows Hello, et avec rien d'autre.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { const pass = JSON.stringify(got) === JSON.stringify(want); if (pass) ok++; else { ko++; console.log('KO', n, '\n  obtenu', JSON.stringify(got), '\n  voulu ', JSON.stringify(want)); } };
const hex = (k: Uint8Array | null) => (k ? Buffer.from(k).toString('hex') : null);

async function main() {
  const rescue = newRescueKey(), { key, head } = await newVault('trois mots au hasard é', rescue);
  const values = { 'fin-tracker-v2': JSON.stringify({ years: { 2026: { nom: 'Épargne 😀' } } }), 'noobtrack-x': 'texte simple', gros: 'a'.repeat(1_500_000) };
  const file = JSON.stringify(seal(values, key, head)), back = JSON.parse(file);
  eq('fichier reconnu', isSealed(back), true);
  eq('rien de lisible dans le fichier', /pargne|fin-tracker|texte simple/.test(file), false);
  eq('mêmes données après', open(back, key), values);
  eq('mot de passe', hex(await openWithPassword(back.head, 'trois mots au hasard é')), hex(key));
  eq('accent écrit autrement par le clavier', hex(await openWithPassword(back.head, 'trois mots au hasard e\u0301')), hex(key));
  eq('mauvais mot de passe', await openWithPassword(back.head, 'trois mots au hasard e'), null);
  eq('clé de secours, tapée en petit et sans tirets', hex(await openWithRescue(back.head, rescue.toLowerCase().replace(/-/g, ' '))), hex(key));
  eq('clé de secours : O pour 0, I pour 1', hex(await openWithRescue(back.head, rescue.replace(/0/g, 'O').replace(/1/g, 'I'))), hex(key));
  eq('autre clé de secours', await openWithRescue(back.head, newRescueKey()), null);
  eq('clé incomplète', await openWithRescue(back.head, rescue.slice(0, 20)), null);
  const secret = randomBytes(32), withHello = { ...head, hello: await wrapHello(key, secret, 'abc', randomBytes(32)) };
  eq('Windows Hello', hex(await openWithHello(withHello, secret)), hex(key));
  eq('autre secret Windows Hello', await openWithHello(withHello, randomBytes(32)), null);
  eq('Windows Hello pas activé', await openWithHello(head, secret), null);
  const changed = { ...head, pass: await wrapPassword(key, 'un autre mot de passe') };
  eq('mot de passe changé : l’ancien ne marche plus', await openWithPassword(changed, 'trois mots au hasard é'), null);
  eq('mot de passe changé : la clé de secours marche encore', hex(await openWithRescue(changed, rescue)), hex(key));
  const altered = { ...back, body: `${back.body[0] === 'A' ? 'B' : 'A'}${back.body.slice(1)}` };
  let refused = false; try { open(altered, key); } catch { refused = true; }
  eq('fichier modifié refusé', refused, true);
  eq('deux clés de secours différentes, 160 bits', [newRescueKey() === newRescueKey(), /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/.test(rescue)], [false, true]);
  eq('anciennes données : le nombre et le texte restent tels quels', asText({ 'noobtrack-a': 5, 'noobtrack-b': 'x', 'fin-tracker-v2': { a: 1 }, autre: 1 }), { 'noobtrack-a': '5', 'noobtrack-b': 'x', 'fin-tracker-v2': '{"a":1}' });
  eq('trop court', passwordProblem('abc'), 'Encore 7 caractères au moins.');
  eq('faciles à deviner', ['motdepasse12', 'aaaaaaaaaaaa', 'azertyuiop1', 'noobitracker'].map((p) => passwordProblem(p) !== null), [true, true, true, true]);
  eq('bons', ['cheval lampe orange', 'Tr0is-petits-chats'].map(passwordProblem), [null, null]);
  console.log(`${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
}
void main();
