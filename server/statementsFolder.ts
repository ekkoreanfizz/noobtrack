import fs from 'node:fs';
import path from 'node:path';

/** The « releves » folder next to the .exe: PDF statements the person drops there, read by the app (never changed, never sent). */
const MAX = 30 * 1024 * 1024;
export interface StatementFile { name: string; at: number }
export function listStatements(dir: string): StatementFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && /\.pdf$/i.test(f.name)).map((f) => ({ name: f.name, stat: fs.statSync(path.join(dir, f.name)) }))
    .filter((f) => f.stat.size > 0 && f.stat.size <= MAX).map((f) => ({ name: f.name, at: Math.round(f.stat.mtimeMs) })).sort((a, b) => b.at - a.at).slice(0, 50);
}
/** Only a file of the list: a name can't lead anywhere else. */
export const readStatement = (dir: string, name: string): Buffer | null => (listStatements(dir).some((f) => f.name === name) ? fs.readFileSync(path.join(dir, name)) : null);
