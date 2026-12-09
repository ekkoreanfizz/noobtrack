// Builds release/Noobtrack.exe (Windows, nothing else to install): the server bundled in one
// file, the built app (dist/) next to it, and Node.js itself, packed by @yao-pkg/pkg.
// No V8 bytecode: it is built on the host and Windows rejects it when the .exe is made on Linux/macOS.
// Run `npm run exe` (it builds the app first). Add `--linux` to also make a Linux binary for tests.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const build = path.join(root, 'build');
fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });
execSync(`npx esbuild server/standalone.ts --bundle --platform=node --target=node22 --format=cjs --outfile=build/serveur.cjs --log-level=warning`, { cwd: root, stdio: 'inherit' });
fs.cpSync(path.join(root, 'dist'), path.join(build, 'dist'), { recursive: true });
fs.writeFileSync(path.join(build, 'package.json'), JSON.stringify({
  name: 'noobtrack', version: '1.0.0', bin: 'serveur.cjs',
  pkg: { assets: ['dist/**/*'] },
}, null, 2));
const targets = [['node22-win-x64', 'Noobtrack.exe']];
if (process.argv.includes('--linux')) targets.push(['node22-linux-x64', 'noobtrack-linux']);
for (const [t, out] of targets) {
  execSync(`npx pkg . --no-bytecode --public-packages "*" --public --targets ${t} --output ${path.join(root, 'release', out)}`, { cwd: build, stdio: 'inherit' });
}
console.log('\nOK : release/Noobtrack.exe');
