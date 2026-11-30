import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type ThemeMode = Theme | 'auto';
export type TextScale = 'normal' | 'large' | 'xlarge';

type ThemeContextType = {
  /** Resolved theme actually applied. */
  theme: Theme;
  /** User choice: light, dark or follow the system / car day-night setting. */
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  toggleTheme: () => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  textScale: TextScale;
  setTextScale: (s: TextScale) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};

const systemDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // XPENG blue night mode stays the default
  const [mode, setModeState] = useState<ThemeMode>(() => read('theme', ['light', 'dark', 'auto'] as const, 'dark'));
  const [system, setSystem] = useState<Theme>(() => (systemDark() ? 'dark' : 'light'));
  const [highContrast, setHC] = useState(() => {
    try {
      const v = localStorage.getItem('xm_high_contrast');
      return v === null ? Boolean(window.matchMedia?.('(prefers-contrast: more)').matches) : v === '1';
    } catch {
      return false;
    }
  });
  const [textScale, setTS] = useState<TextScale>(() => read('xm_text_scale', ['normal', 'large', 'xlarge'] as const, 'normal'));

  useEffect(() => {
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mql) return;
    const on = () => setSystem(mql.matches ? 'dark' : 'light');
    mql.addEventListener?.('change', on);
    return () => mql.removeEventListener?.('change', on);
  }, []);

  const theme: Theme = mode === 'auto' ? system : mode;

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    root.classList.toggle('hc', highContrast);
    root.dataset['textScale'] = textScale;
    root.style.colorScheme = theme;
    try {
      localStorage.setItem('theme', mode);
      localStorage.setItem('xm_high_contrast', highContrast ? '1' : '0');
      localStorage.setItem('xm_text_scale', textScale);
    } catch {
      /* ignore */
    }
  }, [theme, mode, highContrast, textScale]);

  const setMode = useCallback((m: ThemeMode) => setModeState(m), []);
  const toggleTheme = useCallback(() => setModeState(theme === 'light' ? 'dark' : 'light'), [theme]);

  return (
    <ThemeContext.Provider
      value={{ theme, mode, setMode, toggleTheme, highContrast, setHighContrast: setHC, textScale, setTextScale: setTS }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
