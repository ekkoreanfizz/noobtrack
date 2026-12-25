import type { Valuable } from '@/types';
import type { Cell } from '@/import/xlsxRead';
import { uid } from '@/format';
import { withEstimate } from '@/valuables';
import { categoryOf, guessShelf } from '@/shelves';

/** One line read from a table of objects (prices per item). */
export interface ImportLine { name: string; quantity: number; price: number; oldValue: number | null; value: number; note?: string }

const norm = (c: Cell) => String(c ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').trim();
const toNum = (c: Cell): number | null => {
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  const s = String(c ?? '').replace(/[€\s\u00a0\u202f]/g, '').replace(',', '.');
  return s && Number.isFinite(Number(s)) ? Number(s) : null;
};

/** Column whose header matches, preferring "unitaire" and leaving out the "total" ones. */
function col(head: string[], re: RegExp): number {
  const hits = head.map((h, i) => [h, i] as const).filter(([h]) => re.test(h) && !/total/.test(h));
  return (hits.find(([h]) => /unit/.test(h)) ?? hits[0])?.[1] ?? -1;
}

/**
 * Finds the header row (a "Produit" / "Nom" / "Objet" column and a value column), then reads the lines.
 * Lines without a name, without a value, or named "Total" are skipped.
 */
export function parseValuablesTable(rows: Cell[][]): { lines: ImportLine[]; skipped: number } | { error: string } {
  const hi = rows.findIndex((r) => r.some((c) => /^(produit|nom|objet)/.test(norm(c))) && r.some((c) => /valeur|estimation|prix/.test(norm(c))));
  if (hi < 0) return { error: 'Je ne trouve pas la ligne de titres : il faut au moins une colonne « Produit » (ou « Nom ») et une colonne « Valeur ».' };
  const head = rows[hi].map(norm);
  const cName = head.findIndex((h) => /^(produit|nom|objet)/.test(h));
  const cQty = col(head, /quantit|^qte|^nb/);
  const cPrice = col(head, /achat|paye|prix d/);
  const cOld = col(head, /ancien/);
  const cValue = col(head, /valeur actuelle|valeur estimee|estimation|^valeur$/);
  const cSource = col(head, /^source/);
  const cFia = col(head, /fiabilite/);
  const cSealed = col(head, /scelle/);
  if (cValue < 0) return { error: 'Je ne trouve pas la colonne de la valeur actuelle (ex. « Valeur actuelle estimée »).' };
  const lines: ImportLine[] = [];
  let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const name = String(r[cName] ?? '').trim();
    if (!name) continue;
    const value = toNum(r[cValue]);
    if (/^(sous-)?total\b|\btotale?s?\b/.test(norm(name)) || value === null || value <= 0) { skipped++; continue; }
    const q = cQty >= 0 ? toNum(r[cQty]) : null;
    const notes = [
      cSource >= 0 && r[cSource] ? `Source : ${r[cSource]}` : '',
      cFia >= 0 && r[cFia] && r[cFia] !== '—' ? `fiabilité ${String(r[cFia]).toLowerCase()}` : '',
      cSealed >= 0 && /^non/.test(norm(r[cSealed])) ? 'non scellé' : '',
    ].filter(Boolean);
    lines.push({
      name, value, quantity: q && q > 0 ? Math.round(q) : 1,
      price: Math.max(0, (cPrice >= 0 ? toNum(r[cPrice]) : null) ?? 0),
      oldValue: cOld >= 0 ? toNum(r[cOld]) : null,
      note: notes.length ? notes.join(' · ') : undefined,
    });
  }
  return { lines, skipped };
}

/**
 * Adds the lines to the objects. An object of the same name is updated (quantity, price, new estimates)
 * instead of being added twice, so a table can be imported again later.
 */
export function mergeImport(list: Valuable[], lines: ImportLine[], valueDate: string, oldDate: string | null): { list: Valuable[]; added: number; updated: number } {
  const out = [...list];
  let added = 0, updated = 0;
  const key = (s: string) => norm(s).replace(/\s+/g, ' ');
  for (const l of lines) {
    const i = out.findIndex((v) => key(v.name) === key(l.name));
    let v: Valuable = i >= 0 ? { ...out[i] } : { id: uid(), name: l.name, category: categoryOf(guessShelf(l.name)) ?? 'Collection', purchasePrice: 0, estimates: [] };
    v.quantity = l.quantity;
    if (l.price > 0) v.purchasePrice = l.price;
    if (l.note) v.note = l.note;
    if (oldDate && l.oldValue && l.oldValue > 0 && !v.estimates.some((e) => e.date === oldDate)) v = withEstimate(v, oldDate, l.oldValue);
    v = withEstimate(v, valueDate, l.value);
    if (i >= 0) { out[i] = v; updated++; } else { out.push(v); added++; }
  }
  return { list: out, added, updated };
}
