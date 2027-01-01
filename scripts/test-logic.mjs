/** Runs every file of tests/logic (each one stops with an error when a check fails). `npm test`, and before each release. */
import { build } from 'esbuild';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// The figures checked were written in December 2026: every test believes it is that day, like the screen tests (tests/e2e/run.py).
// TEST_DATE tries another one, e.g. TEST_DATE=2027-07-14 npm test.
const day = Date.parse(process.env.TEST_DATE ?? '2026-12-25T17:00:00Z');
if (Number.isNaN(day)) throw new Error('TEST_DATE illisible');
const clock = `{const R=Date,s=${day - Date.now()};globalThis.Date=new Proxy(R,{construct:(t,a,n)=>Reflect.construct(t,a.length?a:[R.now()+s],n),apply:()=>new R(R.now()+s).toString(),get:(t,k)=>k==='now'?()=>R.now()+s:Reflect.get(t,k)})}`;
const dir = 'tests/logic', out = mkdtempSync(path.join(os.tmpdir(), 'noobtrack-tests-'));
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
await build({ entryPoints: files.map((f) => path.join(dir, f)), bundle: true, platform: 'node', tsconfig: 'tsconfig.app.json', outdir: out, outExtension: { '.js': '.cjs' }, logLevel: 'error', banner: { js: clock }, loader: { '.css': 'empty' } });
const failed = files.filter((f) => {
  const r = spawnSync(process.execPath, [path.join(out, f.replace(/\.ts$/, '.cjs'))], { encoding: 'utf8' });
  process.stdout.write(r.status ? `\n✗ ${f}\n${r.stdout}${r.stderr}\n` : '');
  return r.status !== 0;
});
rmSync(out, { recursive: true, force: true });
console.log(failed.length ? `${failed.length} fichier(s) en échec sur ${files.length} : ${failed.join(', ')}` : `${files.length} fichiers de tests : tout passe`);
process.exit(failed.length ? 1 : 0);
