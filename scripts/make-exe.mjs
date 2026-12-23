// Builds release/Noobtrack.exe (Windows, nothing else to install): the server bundled in one
// file, the built app (dist/) next to it, and Node.js itself, packed by @yao-pkg/pkg.
// No V8 bytecode: it is built on the host and Windows rejects it when the .exe is made on Linux/macOS.
// Run `npm run exe` (it builds the app first). Add `--linux` to also make a Linux binary for tests.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setIcon } from './exe-icon.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const build = path.join(root, 'build');
fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
execSync(`npx esbuild server/standalone.ts --bundle --platform=node --target=node22 --format=cjs --outfile=build/serveur.cjs --log-level=warning --define:__APP_VERSION__='"${version}"'`, { cwd: root, stdio: 'inherit' });
fs.cpSync(path.join(root, 'dist'), path.join(build, 'dist'), { recursive: true });
fs.writeFileSync(path.join(build, 'package.json'), JSON.stringify({
  name: 'noobtrack', version, bin: 'serveur.cjs',
  pkg: { assets: ['dist/**/*'] },
}, null, 2));
const targets = [['node22-win-x64', 'Noobtrack.exe']];
if (process.argv.includes('--linux')) targets.push(['node22-linux-x64', 'noobtrack-linux']);
for (const [t, out] of targets) {
  execSync(`npx pkg . --no-bytecode --public-packages "*" --public --targets ${t} --output ${path.join(root, 'release', out)}`, { cwd: build, stdio: 'inherit' });
}
// No black console window: the .exe is marked as a Windows (GUI) program. The subsystem is a
// 2-byte field of the PE optional header (3 = console, 2 = GUI); nothing else in the file moves.
const exe = path.join(root, 'release', 'Noobtrack.exe');
const bin = fs.readFileSync(exe);
const pe = bin.readUInt32LE(0x3c);
if (bin.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Noobtrack.exe : en-tête PE introuvable');
const subsystem = pe + 24 + 68;
if (bin.readUInt16LE(subsystem) !== 3) throw new Error(`Noobtrack.exe : sous-système inattendu (${bin.readUInt16LE(subsystem)})`);
bin.writeUInt16LE(2, subsystem);
setIcon(bin, fs.readFileSync(path.join(root, 'scripts', 'noobtrack.ico')));
fs.writeFileSync(exe, bin);
console.log('\nOK : release/Noobtrack.exe (sans console, avec son icône)');
