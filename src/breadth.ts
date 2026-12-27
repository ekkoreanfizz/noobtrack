/**
 * How many shares go up, in the S&P 500 and in each of its sectors, and which companies carry them.
 * No import with an alias here: `server/sectorBreadth.ts` uses this file too.
 */
export interface Breadth { up: number; down: number; /** Shares whose price was read (a flat one is neither up nor down). */ total: number; /** Change of the whole list, in %. */ pct: number; /** [company, points it adds], biggest first. */ lead: [string, number][]; worst: [string, number][] }
export interface PeriodBreadth { index: Breadth; sectors: Record<string, Breadth> }
export interface Holding { ticker: string; weight: number }
export interface Closes { name: string; /** [day, close], oldest first. */ pts: [string, number][] }

/** « Broadcom Inc. » → « Broadcom », « Alphabet Inc. Class A » → « Alphabet ». */
export function shortCompany(name: string): string {
  let s = name.replace(/\s*\((?:the|de)\)\s*/gi, ' ').replace(/^the\s+/i, '').trim();
  for (let was = ''; was !== s;) {
    was = s;
    s = s.replace(/[\s,]+(?:inc|incorporated|corp|corporation|co|company|companies|ltd|limited|plc|n\.?v|s\.?a|holdings?|group|platforms|systems|technolog(?:y|ies)|networks|class [a-c]|cl [a-c]|common stock|new|&|\(new\))\.?$/i, '').replace(/[\s,&.]+$|\s+and$/gi, '') || was;
  }
  return s.replace(/\.com$/i, '').replace(/^NVIDIA$/, 'Nvidia');
}

const upTo = (pts: [string, number][], day: string) => { let v: [string, number] | null = null; for (const p of pts) { if (p[0] > day) break; v = p; } return v; };
/**
 * Between two closes. Weights are today's, brought back to the start of the period: a share that doubled weighed half
 * as much. A share without a price on the first or the last day is left out.
 */
export function breadthOf(list: Holding[], prices: Map<string, Closes>, from: string, last: string): Breadth | null {
  const read = list.flatMap(({ ticker, weight }) => {
    const p = prices.get(ticker), a = p && upTo(p.pts, from), b = p && upTo(p.pts, last);
    return a && b && b[0] === last && a[1] > 0 ? [{ name: p.name, base: weight / (b[1] / a[1]), change: (b[1] / a[1] - 1) * 100 }] : [];
  });
  const base = read.reduce((s, r) => s + r.base, 0);
  // A list with holes would give a false count.
  if (!base || read.length < list.length * 0.9) return null;
  const by = new Map<string, number>();
  for (const r of read) by.set(r.name, (by.get(r.name) ?? 0) + (r.base * r.change) / base);
  const sorted = [...by].sort((a, b) => b[1] - a[1]);
  return {
    up: read.filter((r) => r.change > 0).length, down: read.filter((r) => r.change < 0).length, total: read.length, pct: sorted.reduce((s, [, x]) => s + x, 0),
    lead: sorted.filter(([, x]) => x > 0).slice(0, 5), worst: sorted.filter(([, x]) => x < 0).slice(-5).reverse(),
  };
}

/** « Broadcom, Meta… font 65 % de la hausse. », or what the index would have done without them. Null when it hardly moved. */
export function carriers(b: Breadth): string | null {
  const up = b.pct > 0, five = up ? b.lead : b.worst;
  if (Math.abs(b.pct) < 0.3 || five.length < 5) return null;
  const names = five.map(([n]) => n), who = `${names.slice(0, -1).join(', ')} et ${names[4]}`;
  const part = five.reduce((s, [, x]) => s + x, 0) / b.pct;
  if (part > 1) return `Sans ${who}, l’indice aurait ${up ? 'baissé' : 'monté'}.`;
  return `${who} font ${Math.round(part * 100)}\u00a0% de la ${up ? 'hausse' : 'baisse'}.`;
}
