import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** What the user picked; "auto" follows the system setting. */
export type ThemeChoice = 'light' | 'dark' | 'auto';
type Theme = 'light' | 'dark';

interface ThemeCtx {
  theme: Theme;
  choice: ThemeChoice;
  setChoice: (c: ThemeChoice) => void;
  toggle: () => void;
}

const KEY = 'noobtrack-theme';
const Ctx = createContext<ThemeCtx>({ theme: 'light', choice: 'light', setChoice: () => {}, toggle: () => {} });

const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    const saved = localStorage.getItem(KEY);
    return saved === 'dark' || saved === 'auto' ? saved : 'light';
  });
  const [sysDark, setSysDark] = useState(systemDark);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setSysDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const theme: Theme = choice === 'auto' ? (sysDark ? 'dark' : 'light') : choice;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.remove('light');
    localStorage.setItem(KEY, choice);
  }, [theme, choice]);

  return (
    <Ctx.Provider value={{ theme, choice, setChoice, toggle: () => setChoice(theme === 'dark' ? 'light' : 'dark') }}>
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  return useContext(Ctx);
}

/** Colours for charts drawn in JS (recharts), matching the CSS palette. */
export function useChartColors() {
  const { theme } = useTheme();
  return theme === 'dark'
    ? {
        bg: '#26201A', border: '#50443A', text: '#F1EAE0', muted: '#B3A698', faint: '#968A7D', grid: '#3A3129',
        pieStroke: '#26201A', brand: '#C69467', gain: '#5FC892', loss: '#F2806F', bar: '#D9CFC3', cash: '#A0978C',
        tooltipBg: '#26201A', tooltipBorder: '#50443A',
      }
    : {
        bg: '#FBF9F4', border: '#CFC4B1', text: '#2B2118', muted: '#6B5E52', faint: '#736658', grid: '#E2DACB',
        pieStroke: '#FBF9F4', brand: '#6B4A32', gain: '#1E7A4C', loss: '#B42318', bar: '#3F3A36', cash: '#857E73',
        tooltipBg: '#FBF9F4', tooltipBorder: '#CFC4B1',
      };
}
