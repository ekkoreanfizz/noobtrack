import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { markAmounts } from '@/hiddenAmounts';

/** What the user picked; "auto" follows the system setting. */
export type ThemeChoice = 'light' | 'dark' | 'auto';
export type Accent = 'brun' | 'foret' | 'ardoise' | 'bordeaux' | 'encre';
export type TextSize = 'small' | 'normal' | 'large';
export type FontPreset = 'moderne' | 'sobre' | 'editorial' | 'douce' | 'lisible';

export const FONTS: { id: FontPreset; label: string; sub: string; display: string; body: string }[] = [
  { id: 'moderne', label: 'Moderne', sub: 'Space Grotesk + Inter', display: "'Space Grotesk'", body: "'Inter Variable'" },
  { id: 'sobre', label: 'Sobre', sub: 'Inter partout', display: "'Inter Variable'", body: "'Inter Variable'" },
  { id: 'editorial', label: 'Éditorial', sub: 'Fraunces + Inter', display: "'Fraunces Variable'", body: "'Inter Variable'" },
  { id: 'douce', label: 'Douce', sub: 'Manrope partout', display: "'Manrope Variable'", body: "'Manrope Variable'" },
  { id: 'lisible', label: 'Très lisible', sub: 'Atkinson Hyperlegible', display: "'Atkinson Hyperlegible'", body: "'Atkinson Hyperlegible'" },
];
type Theme = 'light' | 'dark';

/** Where the eye hides the amounts: each page is « home » or « pages », its windows included. */
export type HidePlace = 'menu' | 'home' | 'pages';
export const HIDE_PLACES: { id: HidePlace; label: string }[] = [
  { id: 'menu', label: 'Menu de gauche' },
  { id: 'home', label: 'Vue d’ensemble' },
  { id: 'pages', label: 'Toutes les autres pages' },
];

export interface Appearance {
  theme: ThemeChoice;
  accent: Accent;
  textSize: TextSize;
  font: FontPreset;
  /** Amounts blurred (the eye of the menu), in the places of `hideIn`. */
  discreet: boolean;
  hideIn: HidePlace[];
  /** Amounts next to the pages in the menu. */
  menuAmounts: boolean;
  /** Page opened at start-up. */
  startPage: string;
  /** Main colour picked freely (hex), instead of one of the presets. */
  primary?: string;
  /** Secondary colour (hex): what is compared to you, second slice of the charts. */
  secondary?: string;
}

/** Proposed secondary colours (the first one is the default grey). */
export const SECONDARIES: { id: string; label: string; hex: string }[] = [
  { id: 'gris', label: 'Gris', hex: '#857E73' },
  { id: 'sable', label: 'Sable', hex: '#C69467' },
  { id: 'sauge', label: 'Sauge', hex: '#6FA387' },
  { id: 'rose', label: 'Rose', hex: '#C9707E' },
  { id: 'ciel', label: 'Ciel', hex: '#5B9BC2' },
];

const hexRgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (c: [number, number, number], to: number, t: number) => c.map((v) => Math.round(v + (to - v) * t)) as [number, number, number];
const lum = ([r, g, b]: [number, number, number]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/** A colour as shown in a theme: lightened in dark mode so it stays readable on a dark background. */
export function shown(hex: string, dark: boolean): [number, number, number] | null {
  const c = hexRgb(hex);
  if (!c) return null;
  return dark && lum(c) < 0.3 ? mix(c, 255, 0.45) : c;
}
const toHex = (c: [number, number, number]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

export const ACCENTS: { id: Accent; label: string; light: string; dark: string }[] = [
  { id: 'brun', label: 'Brun', light: '#6B4A32', dark: '#C69467' },
  { id: 'foret', label: 'Forêt', light: '#2F5D46', dark: '#7FBF9A' },
  { id: 'ardoise', label: 'Ardoise', light: '#3D4F5C', dark: '#9FB4C4' },
  { id: 'bordeaux', label: 'Bordeaux', light: '#7A2E3A', dark: '#D98A96' },
  { id: 'encre', label: 'Encre', light: '#24566F', dark: '#72AACB' },
];
const TEXT_PX: Record<TextSize, string> = { small: '15px', normal: '16px', large: '17.5px' };

export const DEFAULT_APPEARANCE: Appearance = { theme: 'light', accent: 'brun', textSize: 'normal', font: 'sobre', discreet: false, hideIn: ['menu', 'home', 'pages'], menuAmounts: true, startPage: 'dashboard' };
const KEY = 'noobtrack-appearance';

function load(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<Appearance>) };
    const old = localStorage.getItem('noobtrack-theme');
    if (old === 'dark' || old === 'auto') return { ...DEFAULT_APPEARANCE, theme: old };
  } catch {
    /* defaults */
  }
  return DEFAULT_APPEARANCE;
}

interface ThemeCtx {
  theme: Theme;
  choice: ThemeChoice;
  appearance: Appearance;
  setAppearance: (patch: Partial<Appearance>) => void;
  setChoice: (c: ThemeChoice) => void;
  toggle: () => void;
}

const Ctx = createContext<ThemeCtx>({
  theme: 'light', choice: 'light', appearance: DEFAULT_APPEARANCE,
  setAppearance: () => {}, setChoice: () => {}, toggle: () => {},
});

const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAll] = useState<Appearance>(load);
  const [sysDark, setSysDark] = useState(systemDark);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setSysDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const choice = appearance.theme;
  const theme: Theme = choice === 'auto' ? (sysDark ? 'dark' : 'light') : choice;

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('dark', theme === 'dark');
    el.classList.remove('light');
    const custom = appearance.primary ? shown(appearance.primary, theme === 'dark') : null;
    for (const a of ACCENTS) el.classList.toggle(`accent-${a.id}`, !custom && a.id === appearance.accent && a.id !== 'brun');
    // Free main colour: brand, its hover shade, its glow, and white or dark text on it depending on its lightness.
    if (custom) {
      const soft = theme === 'dark' ? mix(custom, 255, 0.15) : mix(custom, 0, 0.15);
      el.style.setProperty('--brand', custom.join(' '));
      el.style.setProperty('--brand-soft', soft.join(' '));
      el.style.setProperty('--brand-glow', `rgba(${custom.join(', ')}, ${theme === 'dark' ? 0.14 : 0.1})`);
      el.style.setProperty('--on-brand', lum(custom) > 0.45 ? '26 22 18' : '255 255 255');
    } else for (const v of ['--brand', '--brand-soft', '--brand-glow', '--on-brand']) el.style.removeProperty(v);
    // Bands and menu: dark shades of a free main colour (its light-theme value, darkened when too light for white text).
    const base = appearance.primary ? shown(appearance.primary, false) : null;
    if (base) {
      const b2 = lum(base) > 0.35 ? mix(base, 0, 0.5) : base;
      const bands: [string, number[]][] = [['--band-2', b2], ['--band-1', mix(b2, 0, 0.3)], ['--band-0', mix(b2, 0, 0.5)], ['--band-3', mix(b2, 255, 0.12)], ['--band-side', mix(b2, 0, 0.42)]];
      for (const [k, v] of bands) el.style.setProperty(k, v.join(' '));
    } else for (const v of ['--band-0', '--band-1', '--band-2', '--band-3', '--band-side']) el.style.removeProperty(v);
    const second = appearance.secondary ? shown(appearance.secondary, theme === 'dark') : null;
    if (second) el.style.setProperty('--second', second.join(' ')); else el.style.removeProperty('--second');
    for (const f of FONTS) el.classList.toggle(`font-${f.id}`, f.id === appearance.font && f.id !== 'moderne');
    el.style.fontSize = TEXT_PX[appearance.textSize];
    localStorage.setItem(KEY, JSON.stringify(appearance));
  }, [theme, appearance]);

  // Before the page is drawn: hidden amounts never show, even for a moment, when the app opens.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('discreet', appearance.discreet);
    document.documentElement.dataset.hide = appearance.hideIn.join(' ');
    return appearance.discreet ? markAmounts() : undefined;
  }, [appearance.discreet, appearance.hideIn]);

  const setAppearance = (patch: Partial<Appearance>) => setAll((a) => ({ ...a, ...patch }));

  return (
    <Ctx.Provider value={{
      theme, choice, appearance, setAppearance,
      setChoice: (c) => setAppearance({ theme: c }),
      toggle: () => setAppearance({ theme: theme === 'dark' ? 'light' : 'dark' }),
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  return useContext(Ctx);
}

/** Colours for charts drawn in JS (recharts), matching the CSS palette. */
export function useChartColors() {
  const { theme, appearance } = useTheme();
  const accent = ACCENTS.find((a) => a.id === appearance.accent) ?? ACCENTS[0];
  const dark = theme === 'dark';
  const brand = appearance.primary && shown(appearance.primary, dark) ? toHex(shown(appearance.primary, dark)!) : dark ? accent.dark : accent.light;
  const second = appearance.secondary && shown(appearance.secondary, dark) ? toHex(shown(appearance.secondary, dark)!) : dark ? '#A0978C' : '#857E73';
  return dark
    ? {
        bg: '#26201A', border: '#50443A', text: '#F1EAE0', muted: '#B3A698', faint: '#968A7D', grid: '#3A3129',
        pieStroke: '#26201A', brand, second, gain: '#5FC892', loss: '#F2806F', bar: '#D9CFC3', cash: '#A0978C',
        tooltipBg: '#26201A', tooltipBorder: '#50443A',
      }
    : {
        bg: '#FBF9F4', border: '#CFC4B1', text: '#2B2118', muted: '#6B5E52', faint: '#736658', grid: '#E2DACB',
        pieStroke: '#FBF9F4', brand, second, gain: '#1E7A4C', loss: '#B42318', bar: '#3F3A36', cash: '#857E73',
        tooltipBg: '#FBF9F4', tooltipBorder: '#CFC4B1',
      };
}
