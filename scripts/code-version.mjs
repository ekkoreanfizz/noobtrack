// After a release: the code to give Aubin in his project (never on GitHub, nor in the release notes).
// Downloads the published Noobtrack.exe, checks it against the notes, and lists what changed since the version before:
// read that list, and only give the code when every commit is known. Usage: node scripts/code-version.mjs [1.9.48]
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { versionCode } from '../server/versionCode.ts';

const REPO = 'https://github.com/ekkoreanfizz/noobtrack';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
git('fetch', '--quiet', '--tags', 'origin');
const tags = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n');
const tag = process.argv[2] ? `v${process.argv[2].replace(/^v/, '')}` : tags[0], before = tags[tags.indexOf(tag) + 1];
if (!tags.includes(tag)) throw new Error(`${tag} n'est pas publiée`);
const get = async (url) => { const r = await fetch(url, { headers: { 'User-Agent': 'Noobtrack' } }); if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
const sha = crypto.createHash('sha256').update(await get(`${REPO}/releases/download/${tag}/Noobtrack.exe`)).digest('hex');
console.log(`${tag}, commit ${git('rev-list', '-1', tag).slice(0, 7)}\nSHA-256 ${sha}`);
if (before) console.log(`\nDepuis ${before} :\n${git('log', '--format=%h %an · %s', `${before}..${tag}`)}`);
console.log(`\nCode de la version : ${versionCode(sha)}`);
