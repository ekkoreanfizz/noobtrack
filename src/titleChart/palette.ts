/** Colours of the title's chart: one blue for what holds the price, one red for what holds it back, violet for what is the user's. */
export interface Palette { bg: string; text: string; ink: string; border: string; grid: [string, string]; label: string; up: string; down: string; vol: { up: string; down: string }; s: string; r: string; moi: string; f: string; rgb: { s: string; r: string }; fill: { s: string; r: string }; txt: { s: string; r: string }; halo: string; /** Contacts circled, and the support to come. */ oval: { on: string; next: string } }

const LIGHT: Palette = {
  bg: '#FFFFFF', text: '#6B5E52', ink: '#2B2118', border: '#CFC4B1', grid: ['rgba(107,94,82,.06)', 'rgba(107,94,82,.1)'], label: '#4A3021', up: '#1E7A4C', down: '#B42318', vol: { up: 'rgba(30,122,76,.8)', down: 'rgba(180,35,24,.75)' },
  s: '#1F5FA8', r: '#D32F2F', moi: '#7A3E9D', f: '#0F766E', rgb: { s: '29,78,196', r: '211,47,47' }, fill: { s: '56,170,250', r: '250,95,90' }, txt: { s: '#163F70', r: '#97211B' }, halo: 'rgba(255,255,255,.92)', oval: { on: '205,220,57', next: '34,197,94' },
};
const DARK: Palette = {
  bg: '#1D1813', text: '#B3A698', ink: '#F1EAE0', border: '#50443A', grid: ['rgba(217,207,195,.05)', 'rgba(217,207,195,.08)'], label: '#5B4636', up: '#5FC892', down: '#F2806F', vol: { up: 'rgba(95,200,146,.75)', down: 'rgba(242,128,111,.75)' },
  s: '#7DB4F2', r: '#FF8A80', moi: '#C9A0EA', f: '#55CBBE', rgb: { s: '110,170,245', r: '255,125,115' }, fill: { s: '56,140,230', r: '225,75,70' }, txt: { s: '#BBD9FB', r: '#FFC2BB' }, halo: 'rgba(29,24,19,.92)', oval: { on: '222,232,80', next: '52,211,120' },
};
export const paletteOf = (dark: boolean) => (dark ? DARK : LIGHT);
/** Colours of the averages: none of those already used by zones, figures and orders. */
export const MEANS = { 10: '#D6408A', 30: '#5560C9', 100: '#0E7C9B', 200: '#B7791F' };
/** Colours offered for a drawing. */
export const PENS: [string, string][] = [['#7A3E9D', 'Violet'], ['#1F5FA8', 'Bleu'], ['#D32F2F', 'Rouge'], ['#1E7A4C', 'Vert'], ['#2B2118', 'Noir']];
/** A black pen turns white on the dark chart. */
export const penColor = (c: string | undefined, p: Palette) => (!c ? p.moi : c === '#2B2118' ? p.ink : c === '#7A3E9D' ? p.moi : c === '#1F5FA8' ? p.s : c === '#D32F2F' ? p.r : c === '#1E7A4C' ? p.up : c);
