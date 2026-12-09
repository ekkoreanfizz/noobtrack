import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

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

export interface Appearance {
  theme: ThemeChoice;
  accent: Accent;
  textSize: TextSize;
  font: FontPreset;
  discreet: boolean;
  /** Page opened at start-up. */
  startPage: string;
}

export const ACCENTS: { id: Accent; label: string; light: string; dark: string }[] = [
  { id: 'brun', label: 'Brun', light: '#6B4A32', dark: '#C69467' },
  { id: 'foret', label: 'Forêt', light: '#2F5D46', dark: '#7FBF9A' },
  { id: 'ardoise', label: 'Ardoise', light: '#3D4F5C', dark: '#9FB4C4' },
  { id: 'bordeaux', label: 'Bordeaux', light: '#7A2E3A', dark: '#D98A96' },
  { id: 'encre', label: 'Encre', light: '#24566F', dark: '#72AACB' },
];
const TEXT_PX: Record<TextSize, string> = { small: '15px', normal: '16px', large: '17.5px' };

export const DEFAULT_APPEARANCE: Appearance = { theme: 'light', accent: 'brun', textSize: 'normal', font: 'moderne', discreet: false, startPage: 'dashboard' };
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
    for (const a of ACCENTS) el.classList.toggle(`accent-${a.id}`, a.id === appearance.accent && a.id !== 'brun');
    el.classList.toggle('discreet', appearance.discreet);
    for (const f of FONTS) el.classList.toggle(`font-${f.id}`, f.id === appearance.font && f.id !== 'moderne');
    el.style.fontSize = TEXT_PX[appearance.textSize];
    localStorage.setItem(KEY, JSON.stringify(appearance));
  }, [theme, appearance]);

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
  return theme === 'dark'
    ? {
        bg: '#26201A', border: '#50443A', text: '#F1EAE0', muted: '#B3A698', faint: '#968A7D', grid: '#3A3129',
        pieStroke: '#26201A', brand: accent.dark, gain: '#5FC892', loss: '#F2806F', bar: '#D9CFC3', cash: '#A0978C',
        tooltipBg: '#26201A', tooltipBorder: '#50443A',
      }
    : {
        bg: '#FBF9F4', border: '#CFC4B1', text: '#2B2118', muted: '#6B5E52', faint: '#736658', grid: '#E2DACB',
        pieStroke: '#FBF9F4', brand: accent.light, gain: '#1E7A4C', loss: '#B42318', bar: '#3F3A36', cash: '#857E73',
        tooltipBg: '#FBF9F4', tooltipBorder: '#CFC4B1',
      };
}
