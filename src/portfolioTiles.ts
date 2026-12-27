export interface Tile { x: number; y: number; w: number; h: number }

/** Squarified treemap: `values` sorted from the biggest, each tile's area exactly in proportion, kept as square as possible. */
export function tiles(values: number[], W: number, H: number): Tile[] {
  const sum = values.reduce((s, v) => s + v, 0), out: Tile[] = [];
  if (!(sum > 0)) return out;
  const area = values.map((v) => (v / sum) * W * H);
  let x = 0, y = 0, w = W, h = H, i = 0;
  const worst = (row: number[], side: number) => { const s = row.reduce((a, b) => a + b, 0); return Math.max(...row.map((a) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a)))); };
  while (i < area.length) {
    const side = Math.min(w, h), row = [area[i++]];
    while (i < area.length && worst([...row, area[i]], side) <= worst(row, side)) row.push(area[i++]);
    const s = row.reduce((a, b) => a + b, 0), thick = s / side;
    let at = 0;
    for (const a of row) {
      const len = a / thick;
      out.push(w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick });
      at += len;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out;
}
