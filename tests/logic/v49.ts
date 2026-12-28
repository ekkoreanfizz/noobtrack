import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { askYahoo } from '../../server/yahooAsk';

// A title that drags at Yahoo is asked again, and does not hold the others back.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const seen: Record<string, number> = {};
let now = 0, most = 0;
const srv = createServer((req, res) => {
  const p = req.url ?? '/', n = (seen[p] = (seen[p] ?? 0) + 1);
  now++; most = Math.max(most, now); res.on('close', () => { now--; });
  if (p === '/muet' || (p === '/traine' && n === 1)) return;
  setTimeout(() => { res.statusCode = p === '/inconnu' ? 404 : 200; res.end(JSON.stringify({ p, n })); }, 30);
});
void (async () => {
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, t = Date.now();
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => askYahoo(`${base}/${i}`)));
  eq('douze titres lus, une fois chacun', [many.every((r) => r.ok), Object.values(seen).every((n) => n === 1)], [true, true]);
  eq('quatre à la fois au plus', most, 4);
  const [slow, other] = await Promise.all([askYahoo(`${base}/traine`), askYahoo(`${base}/autre`)]);
  eq('sans réponse : redemandé, la deuxième réponse est prise', [slow.ok, seen['/traine'], other.ok], [true, 2, true]);
  eq('sans attendre la limite de 8 s', Date.now() - t < 3000, true);
  const no = await askYahoo(`${base}/inconnu`);
  eq('« introuvable » est une réponse : pas redemandé', [no.ok, no.status, seen['/inconnu']], [false, 404, 1]);
  eq('jamais de réponse : échec à la limite', await askYahoo(`${base}/muet`, 1500).then(() => 'réponse', () => 'échec'), 'échec');
  const free = Date.now(); await askYahoo(`${base}/apres`);
  eq('la place est rendue après un échec', Date.now() - free < 500, true);
  srv.closeAllConnections(); srv.close();
  console.log(`v49 : ${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
})();
