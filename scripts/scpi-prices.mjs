/**
 * scpi.json: what one share of an SCPI is worth when it is sold (« prix de retrait »), read on the site of its management company.
 * Run every week by .github/workflows/scpi.yml ; by hand: node scripts/scpi-prices.mjs [--dry] [name…]  (needs pdftotext).
 * A number is written only when it is found in the expected place and is believable; otherwise the SCPI keeps its last entry, or has none.
 * Sites whose terms forbid taking data out are not read, even for one number: Corum, Praemia, BNP Paribas REIM, Novaxia, Urban Premium, Deltager, Linxea.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FILE = new URL('../scpi.json', import.meta.url);
/* « 1 135 € », « 18,72€ », « 189.50 € » */
const N = '(?<![\\d,.])(\\d{1,3}(?:[ .]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?) ?€';
const AFTER = new RegExp(`(?:prix|valeur) de retrait(?:\\(\\d\\)|\\d(?= \\(par part))?(?: \\(par part\\)\\d?)?(?: est de| :| de| au \\d\\d\\/\\d\\d\\/20\\d\\d)? ?${N}`, 'i');
const BEFORE = new RegExp(`${N} prix de retrait`, 'i');
const LF = (code, amc, n) => `https://www.la-francaise.com/fr-fr/investisseur/nos-fonds/actifs-non-cotes/immobilier/scpi.aspx?code=${code}&amcScpi=${amc}&Scpi=${n}`;
/* [name as in src/scpi.ts, page, where the number is, 'pdf' or 'layout' = in the latest quarterly bulletin linked
   from that page, what a buyer pays as written on the page: when it is not the bulletin's, the price has changed since and is left out] */
const LIST = [
  ['ActivImmo', 'https://alderan.fr/scpi-activimmo/', AFTER],
  ['Comète', 'https://alderan.fr/scpi-comete/', AFTER],
  ['Aestiam Agora', 'https://www.aestiam.com/nos-scpi/aestiam-agora/', BEFORE, 'pdf', new RegExp(`${N} prix de la part`, 'i')],
  ['Aestiam Horizon', 'https://www.aestiam.com/nos-scpi/aestiam-horizon/', BEFORE, 'pdf', new RegExp(`${N} prix de la part`, 'i')],
  ['Pierrevenus', 'https://www.aestiam.com/nos-scpi/pierrevenus/', BEFORE, 'pdf', new RegExp(`${N} prix de souscription`, 'i')],
  ['Linaclub', 'https://www.aestiam.com/nos-scpi/linaclub/', BEFORE, 'pdf', new RegExp(`${N} prix de la part`, 'i')],
  ['Affinités Pierre', 'https://www.groupamagan-reim.fr/produits/affinites-pierre/', AFTER, 'pdf', new RegExp(`prix de souscription d’une part : ${N}`, 'i')],
  ['Allianz Diverscity', 'https://www.immovalor.fr/scpi/allianz-diverscity/', /prix de retrait est de (\d+(?:,\d{1,2})?) euros/i],
  ['Altixia Commerces', 'https://www.altixia.fr/scpi-altixia-commerces.php', new RegExp(`frais de souscription = [\\d, ]+€ - [\\d, ]+€ = ${N}`, 'i')],
  ['Cristal Life', 'https://www.inter-gestion.com/corpo/cristal-life', AFTER, 'pdf', new RegExp(`${N} prix de souscription`, 'i')],
  ['Cristal Rente', 'https://www.inter-gestion.com/corpo/cristal-rente', AFTER, 'pdf', new RegExp(`${N} prix de souscription`, 'i')],
  ['Cœur d’Europe', 'https://www.sogenial.fr/societe/scpi-coeur-deurope/', AFTER],
  ['Cœur de Régions', 'https://www.sogenial.fr/societe/scpi-coeur-des-regions/', AFTER],
  ['Cœur de Ville', 'https://www.sogenial.fr/societe/scpi-coeur-de-ville/', AFTER],
  ['Épargne Pierre', 'https://atland-voisin.com/scpi/epargne-pierre/', AFTER],
  ['Épargne Pierre Europe', 'https://atland-voisin.com/scpi/epargne-pierre-europe/', AFTER],
  ['Immorente', 'https://www.sofidy.com/solutions/immorente/', BEFORE, 'pdf'],
  ['Efimmo 1', 'https://www.sofidy.com/solutions/efimmo1/', BEFORE, 'pdf'],
  ['Sofiboutique', 'https://www.sofidy.com/solutions/sofiboutique/', BEFORE, 'pdf'],
  ['Sofidy Europe Invest', 'https://www.sofidy.com/solutions/sofidy-europe-invest/', BEFORE, 'pdf'],
  ['Sofidynamic', 'https://www.sofidy.com/solutions/sofidynamic/', BEFORE, 'pdf'],
  ['Sofipierre', 'https://www.sofidy.com/solutions/sofipierre/', BEFORE, 'pdf'],
  ['Perial Hospitalité Europe (PF Hospitalité Europe)', 'https://www.perial.com/scpi/perial-hospitalite-europe', BEFORE, 'pdf', new RegExp(`prix de part : ${N}`, 'i')],
  ['Perial Opportunités Europe (PFO)', 'https://www.perial.com/scpi/perial-opportunites-europe', BEFORE, 'pdf', new RegExp(`prix de part : ${N}`, 'i')],
  ['Perial Opportunités Territoires', 'https://www.perial.com/scpi/perial-opportunites-territoires', BEFORE, 'pdf', new RegExp(`prix de part : ${N}`, 'i')],
  ['Remake Live', 'https://www.remake.fr/remake-live/', new RegExp(`${N} prix de souscription ?/ ?valeur de retrait`, 'i'), 'pdf', new RegExp(`investir dès ${N}`, 'i')],
  ['Wemo One', 'https://wemo-reim.fr/documents-et-bulletins/', AFTER, 'pdf'],
  ['NCap Continent', 'https://www.normacapital.fr/nos-offres-grand-public/scpi-ncap-continent/', AFTER, 'layout', new RegExp(`chiffres clés de NCap Continent ${N}/part`, 'i')],
  ['NCap Éducation Santé', 'https://www.normacapital.fr/nos-offres-grand-public/scpi-ncap-education-sante/', AFTER, 'layout', new RegExp(`chiffres clés de NCap Education Santé ${N}/part`, 'i')],
  ['NCap Régions', 'https://www.normacapital.fr/nos-offres-grand-public/scpi-vendome-regions/', AFTER, 'layout', new RegExp(`chiffres clés de NCap Régions ${N}/part`, 'i')],
  ['Optimale', 'https://www.consultim-am.com/notre-scpi/', new RegExp(`${N} ?/part valeur de retrait`, 'i'), 'pdf', new RegExp(`prix de souscription par part ${N}`, 'i')],
  ['MomenTime', 'https://www.arkea-reim.com/immobilier/pa_92423/scpi-momentime', AFTER],
  ['Transitions Europe', 'https://www.arkea-reim.com/immobilier/pa_89367/scpi-transitions-europe', AFTER],
  ['Pierval Santé', 'https://www.euryale-am.fr/nos-solutions/pierval-sante/', AFTER],
  ['Log In', 'https://theoreim.com/scpi-login/', AFTER],
  ['Iroko Zen', 'https://www.iroko.eu/bulletins-trimestriels/', AFTER, 'quarter'],
  ['LF Avenir Santé', LF('Q1', 18149, 'LF-Avenir-Sante'), AFTER],
  ['LF Croissance & Territoires', LF('PI', 18073, 'LF-Croissance-Territoires'), AFTER],
  ['LF Opportunité Immo', LF('G0', 17148, 'LF-Opportunite-Immo'), AFTER],
];

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; Noobtrack)' };
async function get(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`le site répond ${r.status}`);
  return r;
}
const NAMED = { amp: '&', nbsp: ' ', euro: '€', eacute: 'é', egrave: 'è', agrave: 'à', rsquo: '’', quot: '"' };
const unescape = (s) => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
const flat = (s) => s.replace(/[\s\u00a0\u202f]+/g, ' ');
const pageText = (html) => flat(unescape(html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')));

/** Year and quarter of a bulletin from its address: its name first, else the month it was put online. */
function when(url) {
  const s = decodeURIComponent(url), yy = (y) => Number(y) % 100;
  let m = /(20\d\d)[-_ ]?([1-4])t/i.exec(s); if (m) return yy(m[1]) * 4 + +m[2];
  m = /(20\d\d)[-_ ]?t([1-4])/i.exec(s); if (m) return yy(m[1]) * 4 + +m[2];
  m = /([1-4])t[-_ ]?(20\d\d|2\d)(?!\d)/i.exec(s); if (m) return yy(m[2]) * 4 + +m[1];
  m = /t([1-4])[-_ (]*(20\d\d|2\d)(?!\d)/i.exec(s); if (m) return yy(m[2]) * 4 + +m[1];
  m = /(?:^|\D)(0[3-9]|1[0-2])(20\d\d)(?!\d)/.exec(s); if (m) return yy(m[2]) * 4 + Math.floor(+m[1] / 3);
  m = /\/(20\d\d)\/(\d\d)\//.exec(s); if (m) return yy(m[1]) * 4 + (Number(m[2]) - 1) / 3;
  return 0;
}
async function bulletin(html, page, mode) {
  const links = [...html.matchAll(/(?:href|data-url|data-href)=["']([^"']+)/g)].map((m) => { try { return new URL(unescape(m[1]), page).href; } catch { return ''; } })
    .filter((h) => /bulletin|[_/%-]bti?(?![a-z])|%20bti|bpi|bul_/i.test(h) && (/\.pdf/i.test(h) || /normacapital/.test(h)));
  const last = links.sort((a, b) => when(b) - when(a))[0];
  if (!last) throw new Error('bulletin pas trouvé');
  const file = join(mkdtempSync(join(tmpdir(), 'scpi-')), 'b.pdf');
  writeFileSync(file, Buffer.from(await (await get(last)).arrayBuffer()));
  return { text: flat(execFileSync('pdftotext', [mode, file, '-'], { maxBuffer: 2e7, stdio: ['ignore', 'pipe', 'ignore'] }).toString()), source: last };
}
/** Iroko has one page per quarter: the latest that exists. */
async function quarter(page) {
  const d = new Date(); let q = Math.floor(d.getUTCMonth() / 3), y = d.getUTCFullYear();
  for (let i = 0; i < 4; i++) {
    if (q === 0) { q = 4; y--; }
    const source = `${page}q${q}-${y}`;
    try { return { text: pageText(await (await get(source)).text()), source }; } catch { q--; }
  }
  throw new Error('bulletin pas trouvé');
}
const number = (s) => Number(s.replace(/ |\.(?=\d{3})/g, '').replace(',', '.'));

async function read([name, page, where, kind, buy]) {
  const { text, source, paid } = kind === 'quarter' ? await quarter(page) : await (async () => {
    const html = await (await get(page)).text();
    if (!kind) return { text: pageText(html), source: page };
    const paid = buy && buy.exec(pageText(html)); if (buy && !paid) throw new Error('prix d’achat pas trouvé sur la page');
    return { ...await bulletin(html, page, kind === 'layout' ? '-layout' : '-raw'), paid: paid && number(paid[1]) };
  })();
  const m = where.exec(text); if (!m) throw new Error('prix de retrait pas trouvé');
  const price = number(m[1]); if (!(price >= 5 && price <= 2500)) throw new Error(`prix pas croyable : ${m[1]}`);
  if (paid) {
    const near = [...text.slice(Math.max(0, m.index - 8000), m.index + 8000).matchAll(new RegExp(N, 'g'))].map((x) => number(x[1]));
    if (!near.includes(paid)) throw new Error(`prix changé depuis le bulletin (${paid} € sur la page)`);
  }
  return { name, price, source, context: text.slice(Math.max(0, m.index - 70), m.index + m[0].length + 20) };
}

const args = process.argv.slice(2), dry = args.includes('--dry'), only = args.filter((a) => a !== '--dry');
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { prices: [] };
const today = new Date().toISOString().slice(0, 10), out = new Map(old.prices.map((p) => [p.name, p])), todo = LIST.filter((l) => !only.length || only.includes(l[0])), notes = [];
const count = todo.length; let done = 0;
const later = (s) => new Promise((ok) => setTimeout(ok, s * 1000)); // a busy site often answers a little later
const work = async () => {
  for (let l; (l = todo.shift());) {
    try {
      const r = await read(l).catch(() => later(5).then(() => read(l))).catch((e) => /répond 5|fetch failed|timeout/i.test(e.message) ? later(30).then(() => read(l)) : Promise.reject(e)), last = out.get(l[0]);
      if (dry) console.log(`${r.name} : ${r.price} | ${r.context}`);
      // A share cut in ten, a page that changed: a big jump is looked at by someone before it is written.
      if (last && Math.abs(r.price / last.price - 1) > 0.25) { notes.push(`${l[0]} : ${last.price} → ${r.price}, à vérifier (${r.source})`); continue; }
      out.set(l[0], { name: l[0], price: r.price, read: today, since: last && last.price === r.price ? last.since : today, source: r.source }); done++;
    } catch (e) { notes.push(`${l[0]} : ${e.message} (${l[1]})`); }
  }
};
await Promise.all(Array.from({ length: 6 }, work));
const prices = [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
console.log(`${done} prix relus sur ${count}`); notes.forEach((n) => console.log('À VOIR', n));
if (!dry) writeFileSync(FILE, `{"prices":[\n${prices.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
if (!done) process.exit(1);
