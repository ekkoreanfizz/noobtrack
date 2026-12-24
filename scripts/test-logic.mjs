/** Runs every file of tests/logic (each one stops with an error when a check fails). `npm test`, and before each release. */
import { build } from 'esbuild';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const dir = 'tests/logic', out = mkdtempSync(path.join(os.tmpdir(), 'noobtrack-tests-'));
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
await build({ entryPoints: files.map((f) => path.join(dir, f)), bundle: true, platform: 'node', tsconfig: 'tsconfig.app.json', outdir: out, outExtension: { '.js': '.cjs' }, logLevel: 'error', loader: { '.css': 'empty' } });
const failed = files.filter((f) => {
  const r = spawnSync(process.execPath, [path.join(out, f.replace(/\.ts$/, '.cjs'))], { encoding: 'utf8' });
  process.stdout.write(r.status ? `\n✗ ${f}\n${r.stdout}${r.stderr}\n` : '');
  return r.status !== 0;
});
rmSync(out, { recursive: true, force: true });
console.log(failed.length ? `${failed.length} fichier(s) en échec sur ${files.length} : ${failed.join(', ')}` : `${files.length} fichiers de tests : tout passe`);
process.exit(failed.length ? 1 : 0);
