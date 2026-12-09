import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'dark' | 'light';

interface ThemeCtx {
  theme: Theme;
  toggle: () => void;
}

const Ctx = createContext<ThemeCtx>({ theme: 'dark', toggle: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('fin-tracker-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    localStorage.setItem('fin-tracker-theme', theme);
  }, [theme]);

  return (
    <Ctx.Provider
      value={{ theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  return useContext(Ctx);
}

export function useChartColors() {
  const { theme } = useTheme();
  return theme === 'dark'
    ? {
        bg: '#141b26',
        border: '#2a3647',
        text: '#e6edf3',
        muted: '#8b98a9',
        faint: '#5a6678',
        grid: '#1e2735',
        pieStroke: '#0f141c',
        brand: '#3dd68c',
        tooltipBg: '#141b26',
        tooltipBorder: '#2a3647',
      }
    : {
        bg: '#ffffff',
        border: '#c4cdd9',
        text: '#1a2332',
        muted: '#5a6b80',
        faint: '#8b98a9',
        grid: '#dde3ec',
        pieStroke: '#ffffff',
        brand: '#15a34a',
        tooltipBg: '#ffffff',
        tooltipBorder: '#c4cdd9',
      };
}
