import type { Chapter } from '@/feeds';
import { KNOWN_NAMES, plain, titleLabel } from '@/videoTitles';

/**
 * What an article (or a video's transcript pasted by the user) talks about: its titles, its themes and the author's
 * own sentences that take a position. No AI and nothing deduced: names found in the text, sentences quoted as written.
 */
export interface Mention { label: string; symbol: string | null; count: number; /** The article gives it its own part. */ own: boolean; quotes: string[]; at?: number; time?: string }
export interface Theme { label: string; count: number }
export interface TextRead { titles: Mention[]; themes: Theme[]; views: string[] }
/** A line held or followed by the user: its name is looked for too. */
export interface OwnName { name: string; symbol: string }

/** Without accents, letter for letter: a place in the result is the same place in the text. */
const strip = (s: string) => s.replace(/[À-ÿŒœ]/g, (c) => c.normalize('NFD')[0]);
const written = (s: string) => (s === s.toUpperCase() ? titleLabel(s) : s);
/** Names that are also everyday words: only read with a capital, or never. */
const NEVER = new Set(['TOTAL', 'UNIFY', 'ARES', 'ENR', 'ODET', 'JOHNSON', 'C']);
const COMMON = new Set(['ORANGE', 'VISA', 'META', 'APPLE', 'INTEL', 'AMG', 'STIF', 'SWORD', 'SEB', 'SCOR', 'ELIS', 'HP', 'BOOKING', 'SAP', 'CAPITAL B', 'IT LINK', 'GAP', 'ARM', 'COHERENT', 'CELSIUS', 'HILTON', 'FORD', 'ING', 'UPS', 'STEF', 'LISI', 'SNOWFLAKE', 'DELL', 'CREDO', '3M', 'SIKA', 'VICAT', 'MERCK', 'CORNING', 'P G']);
/** A word with a capital that is no known name: the sentence may be about another company. */
const otherName = (s: string) => /[^.!?…«"“\s]\s(?!Fed\b|Wall\b|Street\b|États|Unis\b|France\b|Europe\b)[A-ZÀ-Ý][a-zà-ÿ]{3,}/.test(s);

const nameRegex = (names: string[], anyCase: boolean) => {
  const one = (n: string) => n.split(' ').map((w, i) => (anyCase && !COMMON.has(n) ? w.replace(/[A-Z]/g, (c) => `[${c}${c.toLowerCase()}]`)
    : (i === 0 ? w[0] : `[${w[0]}${w[0].toLowerCase()}]`) + w.slice(1).replace(/[A-Z]/g, (c) => `[${c}${c.toLowerCase()}]`))).join('[^A-Za-z0-9\\n]{1,3}');
  return new RegExp(`(?<![A-Za-z0-9])(?:${names.map(one).join('|')})(?![A-Za-z0-9])`, 'g');
};

/** The names to look for: the checked table, then the user's own lines (which win). */
function finder(own: OwnName[], anyCase: boolean) {
  const map = new Map<string, string>(KNOWN_NAMES);
  for (const o of own) { const k = plain(o.name); if (k.length >= 4) map.set(k, o.symbol.toUpperCase()); }
  const names = [...map.keys()].filter((k) => !NEVER.has(k)).sort((a, b) => b.length - a.length);
  const re = nameRegex(names, anyCase);
  return (text: string) => [...strip(text).matchAll(re)].map((m) => ({ label: written(text.slice(m.index, m.index + m[0].length)), symbol: map.get(plain(m[0]))! })).filter((x) => x.symbol);
}

/** What he holds, buys, sells, then what he thinks: only sentences written in the first person. */
const ACTS = /\b(j['’]ai (?:[a-zéèà]+ )?(?:achet|rachet|vend|revend|allég|renforc|solder|soldé|initi|pris|repris|conserv|gard|coup|sorti)|je (?:n['’]|ne |la |le |l['’]|les |me |m['’])*(?:achèt|rachèt|vends|garde|conserve|renforce|allège|reste (?:actionnaire|positionn|investi|acheteur|à l['’]écart))|(?:en|mon) portefeuille\b|ma (?:ligne|position)\b|mes (?:lignes|positions)\b|mes valeurs|fond de portefeuille)/i;
const VIEWS = /\b(conviction|je (?:n['’]|ne |la |le |l['’]|les |me |m['’]|suis |reste )*(?:pense|crois|préfère|aime|doute|convaincu|persuadé|confiant|prudent|vois|surveille|attends|trouve)|aucun doute|à mon avis|selon moi|pour moi|j['’](?:aime|attends|estime))/i;

/** Sentences of a paragraph (« 4,09 milliards », « 8.5 % » are not cut). */
const sentences = (p: string) => p.split(/(?<=[.!?…])\s+(?=[«"“A-ZÀ-Ý])/).map((s) => s.trim()).filter(Boolean);
const quotable = (s: string) => s.length >= 25 && !/abonn|newsletter|graphique publié|une alerte sur X|astérisque|cliquer/i.test(s);
const cut = (s: string, max = 220) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(' ', max))}…`);

const THEMES: [string, RegExp][] = [
  ['Intelligence artificielle', /\bI\.?A\b|intelligence artificielle/], ['Semi-conducteurs', /semi-?conducteur|\bpuces?\b/i], ['Centres de données', /centres? de données|data ?centers?/i],
  ['Cybersécurité', /cybers[ée]curité/i], ['Défense', /\bla défense\b|secteur (?:de la )?défense|réarmement/i], ['Spatial', /\b(?:le|du) spatial\b|satellites?/i], ['Aéronautique', /aéronautique|aérospatial/i],
  ['Automobile', /automobile/i], ['Luxe', /\b(?:le|du) luxe\b/i], ['Banques', /\bbanques?\b|bancaires?\b/i], ['Santé', /pharma|médicaments?|obésité/i], ['Pétrole et gaz', /pétrole|\bbrent\b|gaz naturel/i],
  ['Électricité et nucléaire', /nucléaire|électrification|réseaux? électriques?|uranium/i], ['Or et métaux', /\bl['’]or\b|\bcuivre\b|métaux/i], ['Taux et banques centrales', /\bFed\b|\bBCE\b|taux d['’]intérêt|taux directeurs?|obligataire/],
  ['Inflation', /inflation/i], ['Emploi américain', /chômage|créations d['’]emplois?/i], ['Droits de douane', /droits de douane|tarifs douaniers/i], ['Immobilier', /immobilier|foncières?/i], ['Consommation', /consommateurs?|consommation/i], ['Bitcoin et crypto', /bitcoin|crypto/i],
];

const NAME_ALONE = /^[A-ZÀ-Ý0-9][\p{L}0-9&'’.-]*(?: [A-ZÀ-Ý0-9&][\p{L}0-9&'’.-]*){0,2}$/u;
const NOT_A_NAME = /^(?:États-Unis|France|Europe|Asie|Conclusion|Introduction|Lundi|Mardi|Mercredi|Jeudi|Vendredi|Bonne|Bon|Sommaire|En|Le|La|Les|Un|Une|Mon|Mes|Ce|Partie|Analyse|Petite|Passons|S['’]abonner)(?=\s|$)/i;

/** An article, one paragraph per line: a short line that is only a name opens the part of this title. */
export function readArticle(text: string, own: OwnName[] = []): TextRead {
  const find = finder(own, false);
  const map = new Map<string, Mention>();
  const add = (m: { label: string; symbol: string }) => {
    let t = map.get(m.symbol);
    if (!t) map.set(m.symbol, t = { label: m.label, symbol: m.symbol, count: 0, own: false, quotes: [] });
    return t;
  };
  const themes = new Map<string, number>();
  const acts: string[] = [], views: string[] = [];
  const unknown: Mention[] = [];
  let part: Mention | null = null;
  const lines = text.normalize('NFC').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const hits = find(line);
    const names = new Set(hits.map((h) => h.symbol));
    const head = line.replace(/\s+[—–]\s.*$/, '');
    if (head.length <= 48 && !/[.!?:;…]$/.test(line)) {
      // A heading: the title it names, or the end of the part before (« #Conclusion »).
      const alone = names.size === 1 && (plain(head).startsWith(plain(hits[0].label)) || plain(head).length <= plain(hits[0].label).length + 14);
      if (alone) { part = add(hits[0]); part.own = true; part.count++; continue; }
      if (line.startsWith('#') || head.length < 32) {
        // A name that is not in the table: kept as written, its symbol is searched later (dropped if there is none).
        part = NAME_ALONE.test(head) && !NOT_A_NAME.test(head) ? { label: head, symbol: null, count: 1, own: true, quotes: [] } : null;
        if (part && !unknown.some((u) => u.label === head)) unknown.push(part);
        continue;
      }
    }
    for (const h of hits) add(h).count++;
    for (const [label, re] of THEMES) if (re.test(line)) themes.set(label, (themes.get(label) ?? 0) + 1);
    for (const s of sentences(line)) {
      const act = ACTS.test(s);
      if ((!act && !VIEWS.test(s)) || !quotable(s)) continue;
      const about = [...new Set(find(s).map((h) => h.symbol))];
      // A sentence without a name is about the title of its part; one that names several is not given to any of them.
      const t = about.length === 1 && find(cut(s)).length ? map.get(about[0]) : about.length === 0 && !otherName(s) ? part : null;
      if (t) { if (act) t.quotes.unshift(cut(s)); else t.quotes.push(cut(s)); }
      else (act ? acts : views).push(cut(s));
    }
  }
  const titles = [...map.values(), ...unknown].map((t) => ({ ...t, quotes: [...new Set(t.quotes)].slice(0, 3) }));
  return {
    titles: titles.sort((a, b) => Number(b.own) - Number(a.own) || b.count - a.count),
    themes: [...themes].map(([label, count]) => ({ label, count })).filter((t) => t.count >= 2).sort((a, b) => b.count - a.count).slice(0, 8),
    views: [...new Set([...acts, ...views])].slice(0, 5),
  };
}

const STAMP = /^\s*\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?(?:\s*\d+\s*(?:heures?|minutes?|secondes?)[\d\sa-z,]*?(?:secondes?|minutes?))?\s*(.*)$/i;
const secs = (t: string) => t.split(':').reduce((s, x) => s * 60 + Number(x), 0);
/** Captions often have no capitals: « saint gobain » → « Saint Gobain ». */
const spoken = (s: string) => (s === s.toLowerCase() ? titleLabel(s.toUpperCase().replace(/- /g, '-')) : s);
/** The whole page may have been copied: its table of contents and the videos beside also hold times. The transcript is the longest run of times going forward. */
function transcriptOf(page: string): string {
  const runs: { lines: string[]; times: number }[] = [{ lines: [], times: 0 }];
  let last = -1;
  for (const line of page.split('\n')) {
    const m = line.normalize('NFC').match(STAMP);
    if (m) {
      const at = secs(m[1]);
      if (at < last) runs.push({ lines: [], times: 0 });
      last = at;
      runs[runs.length - 1].times++;
    }
    runs[runs.length - 1].lines.push(line);
  }
  return runs.reduce((a, b) => (b.times > a.times ? b : a)).lines.join('\n');
}
/** A transcript copied from YouTube (« 6:05 » then the words): the first minute of each title named in it. */
export function readTranscript(page: string, own: OwnName[] = [], chapters: Chapter[] = []): Mention[] {
  const text = transcriptOf(page);
  const find = finder(own, true);
  const map = new Map<string, Mention>();
  let at = -1, time = '';
  let before = '', beforeAt = -1, beforeTime = '';
  const take = (words: string, a: number, t: string) => {
    for (const h of find(words)) {
      const m = map.get(h.symbol);
      if (m) m.count++;
      else map.set(h.symbol, { label: spoken(h.label), symbol: h.symbol, count: 1, own: false, quotes: [], at: a, time: t });
    }
  };
  // The whole text line by line; a name cut between two lines is read on both joined.
  for (const raw of text.split('\n')) {
    const m = raw.normalize('NFC').match(STAMP);
    let words = raw.normalize('NFC').trim();
    if (m) { at = secs(m[1]); time = m[1]; words = m[2].trim(); }
    if (at < 0 || !words || chapters.some((c) => c.title === words)) continue;
    take(words, at, time);
    if (before) {
      const cutName = find(`${before.split(' ').slice(-2).join(' ')} ${words.split(' ').slice(0, 2).join(' ')}`).filter((h) => !map.has(h.symbol));
      for (const h of cutName) map.set(h.symbol, { label: spoken(h.label), symbol: h.symbol, count: 1, own: false, quotes: [], at: beforeAt, time: beforeTime });
    }
    before = words; beforeAt = at; beforeTime = time;
  }
  return [...map.values()].sort((a, b) => a.at! - b.at!);
}

/** The feed gives only the first lines of an article kept for subscribers. */
export const isCut = (text: string) => /read more\s*$/i.test(text) || text.trim().length < 1500;
