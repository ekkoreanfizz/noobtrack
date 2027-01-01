import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import { download } from '../../server/update';
import { isCodeOf, versionCode } from '../../server/versionCode';

// Mise à jour : un téléchargement coupé ou muet s'arrête avec un message, au lieu d'attendre sans fin.
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.log('KO', n, '→', JSON.stringify(got), 'attendu', JSON.stringify(want)); } };

async function main() {
  // Le code d'une version : toujours le même pour un fichier, différent dès que le fichier change.
  const sha = '4c5ca09ce4ee40a4e26b9d2a137c4286312f852ec2d1f7225cb025f42b240843', other = '5' + sha.slice(1), c = versionCode(sha);
  eq('code : quatre groupes de quatre', /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(c), true);
  eq('code : début de l’empreinte en base 32', versionCode('f'.repeat(20) + '0'.repeat(44)), 'ZZZZ-ZZZZ-ZZZZ-ZZZZ');
  eq('code : valeur connue', versionCode('0'.repeat(19) + '1' + '0'.repeat(44)), '0000-0000-0000-0001');
  eq('code : accepté, recopié à la main aussi', [c, ` ${c.toLowerCase().replace(/-/g, ' ')} `, c.replace(/0/g, 'o').replace(/1/g, 'l')].map((t) => isCodeOf(t, sha)), [true, true, true]);
  eq('code : refusé', [isCodeOf(c, other), isCodeOf(c.slice(0, -1), sha), isCodeOf('', sha), isCodeOf(undefined, sha), isCodeOf([c], sha), isCodeOf(c, '')], [false, false, false, false, false, false]);
  const whole = Buffer.alloc(200_000, 7), to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'maj-')), 'nouveau.exe');
  const srv = http.createServer((q, r) => {
    if (q.url === '/muet-debut') return;
    if (q.url === '/ailleurs') { r.writeHead(302, { Location: `http://localhost:${port}/entier` }).end(); return; }
    if (q.url === '/absent') { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Length': whole.length });
    if (q.url === '/entier') { r.end(whole); return; }
    r.write(whole.subarray(0, 50_000));
    if (q.url === '/coupe') setTimeout(() => r.destroy(), 50);
  }).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const port = (srv.address() as AddressInfo).port;
  const get = http.get as unknown as typeof https.get;
  const go = (u: string, file = to) => Promise.race([
    download(`http://localhost:${port}/${u}`, file, 300, get).then(() => 'fini', (e: Error) => e.message),
    new Promise((r) => setTimeout(() => r('attend toujours'), 4000)),
  ]);
  const cut = 'le téléchargement s’est interrompu. Vérifie ta connexion, puis réessaie';
  eq('coupé au milieu', await go('coupe'), cut);
  eq('muet au milieu', await go('muet'), cut);
  eq('muet dès le début', await go('muet-debut'), cut);
  eq('fichier absent', await go('absent'), 'téléchargement : HTTP 404');
  eq('réessai, avec redirection', [await go('ailleurs'), fs.readFileSync(to).equals(whole)], ['fini', true]);
  srv.closeAllConnections(); srv.close();
  fs.rmSync(path.dirname(to), { recursive: true, force: true });
  console.log(`${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
}
void main();
