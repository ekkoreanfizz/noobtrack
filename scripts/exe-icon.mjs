// Puts a .ico in place of the icon of a Windows .exe (Node.js's own one, left by pkg), inside the
// same bytes: nothing moves, so the files pkg appended to the .exe stay where it expects them.
// Each picture of the .ico must therefore fit in the one of the same size it replaces.
const RT_ICON = 3;
const RT_GROUP_ICON = 14;

/** Resources of a PE file: [{ type, id, offset, size }] (offsets in the file). */
function resources(bin) {
  const pe = bin.readUInt32LE(0x3c);
  const count = bin.readUInt16LE(pe + 6);
  const opt = pe + 24;
  const table = opt + bin.readUInt16LE(pe + 20);
  const rva = bin.readUInt32LE(opt + 112 + 2 * 8); // PE32+ : data directory no 2 = resources
  const at = (addr) => {
    for (let i = 0; i < count; i++) {
      const s = table + i * 40;
      const start = bin.readUInt32LE(s + 12);
      if (addr >= start && addr < start + bin.readUInt32LE(s + 16)) return bin.readUInt32LE(s + 20) + addr - start;
    }
    throw new Error('exe : adresse de ressource introuvable');
  };
  const root = at(rva);
  const out = [];
  const walk = (dir, path) => {
    const n = bin.readUInt16LE(dir + 12) + bin.readUInt16LE(dir + 14);
    for (let i = 0; i < n; i++) {
      const id = bin.readUInt32LE(dir + 16 + i * 8);
      const to = bin.readUInt32LE(dir + 20 + i * 8);
      if (to >= 0x80000000) walk(root + (to - 0x80000000), [...path, id]);
      else out.push({ type: path[0], id: path[1], offset: at(bin.readUInt32LE(root + to)), size: bin.readUInt32LE(root + to + 4) });
    }
  };
  walk(root, []);
  return out;
}

/** Replaces the .exe's icon in `bin` (changed in place) with the pictures of `ico`. */
export function setIcon(bin, ico) {
  const all = resources(bin);
  const group = all.find((r) => r.type === RT_GROUP_ICON);
  if (!group) throw new Error('exe : aucune icône à remplacer');
  const pictures = new Map(); // width (0 = 256) → bytes
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const e = 6 + i * 16;
    const start = ico.readUInt32LE(e + 12);
    pictures.set(ico[e], ico.subarray(start, start + ico.readUInt32LE(e + 8)));
  }
  for (let i = 0; i < bin.readUInt16LE(group.offset + 4); i++) {
    const e = group.offset + 6 + i * 14;
    const slot = all.find((r) => r.type === RT_ICON && r.id === bin.readUInt16LE(e + 12));
    const picture = pictures.get(bin[e]);
    if (!slot || !picture) throw new Error(`exe : pas d’icône de ${bin[e] || 256} pixels`);
    if (picture.length > slot.size) throw new Error(`exe : icône de ${bin[e] || 256} pixels trop lourde (${picture.length} > ${slot.size})`);
    bin.fill(0, slot.offset, slot.offset + slot.size);
    picture.copy(bin, slot.offset);
  }
}
