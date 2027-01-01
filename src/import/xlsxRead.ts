/**
 * Reads the first sheet of an Excel file (.xlsx) without any library: the file is a zip of XML files.
 * Returns the rows as arrays of cells (text or number), column A first. Values of formulas are the ones
 * saved in the file.
 */
export type Cell = string | number | null;

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Files of a zip, by name (only those asked for are decompressed). */
export async function unzipBytes(buf: ArrayBuffer, wanted: (name: string) => boolean): Promise<Record<string, Uint8Array>> {
  const b = new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('pas un fichier zip');
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const out: Record<string, Uint8Array> = {};
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), size = u32(b, p + 20), nLen = u16(b, p + 28), xLen = u16(b, p + 30), cLen = u16(b, p + 32);
    const local = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nLen));
    p += 46 + nLen + xLen + cLen;
    if (!wanted(name)) continue;
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const raw = b.subarray(start, start + size);
    out[name] = method === 0 ? raw : await inflate(raw);
  }
  return out;
}

/** Same, as text. */
async function unzip(buf: ArrayBuffer, wanted: (name: string) => boolean): Promise<Record<string, string>> {
  const dec = new TextDecoder();
  return Object.fromEntries(Object.entries(await unzipBytes(buf, wanted)).map(([name, bytes]) => [name, dec.decode(bytes)]));
}

const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');
const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+$/, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

export function sheetRows(sheetXml: string, shared: string[]): Cell[][] {
  const rows: Cell[][] = [];
  for (const row of sheetXml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? rows.length + 1) - 1;
    const cells: Cell[] = [];
    for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+\d+)"/.exec(c[1])?.[1];
      const t = /\bt="(\w+)"/.exec(c[1])?.[1];
      const body = c[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let val: Cell = null;
      if (t === 's') val = v !== undefined ? shared[Number(v)] ?? null : null;
      else if (t === 'inlineStr') val = texts(body);
      else if (t === 'str' || t === 'e') val = v !== undefined ? unxml(v) : null;
      else if (t === 'b') val = v === '1' ? 'VRAI' : 'FAUX';
      else if (v !== undefined && v !== '') val = Number(v);
      cells[ref ? colIndex(ref) : cells.length] = val;
    }
    rows[r] = Array.from(cells, (x) => x ?? null);
  }
  return Array.from(rows, (x) => x ?? []);
}

export async function readXlsx(buf: ArrayBuffer): Promise<Cell[][]> {
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n.startsWith('xl/worksheets/sheet'));
  const shared = [...(files['xl/sharedStrings.xml'] ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  // First sheet in the workbook order.
  let sheet = '';
  const firstId = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(files['xl/workbook.xml'] ?? '')?.[1];
  const target = firstId && new RegExp(`<Relationship\\b[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`).exec(files['xl/_rels/workbook.xml.rels'] ?? '')?.[1]
    || (firstId && new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${firstId}"`).exec(files['xl/_rels/workbook.xml.rels'] ?? '')?.[1]);
  if (target) sheet = files[`xl/${target.replace(/^\/?xl\//, '').replace(/^\//, '')}`] ?? '';
  if (!sheet) sheet = files['xl/worksheets/sheet1.xml'] ?? Object.entries(files).find(([n]) => n.startsWith('xl/worksheets/sheet'))?.[1] ?? '';
  if (!sheet) throw new Error('aucune feuille trouvée');
  return sheetRows(sheet, shared);
}
