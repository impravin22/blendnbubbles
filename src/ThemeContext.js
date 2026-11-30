import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Set only when a visitor picks a theme. Without it the site follows the
// device. The inline script in public/index.html reads the same keys before
// first paint, so keep the two in step.
export const THEME_KEY = 'bnb-theme';

// The previous site wrote 'light' here on every visit, so only 'dark' is a
// real choice worth carrying over.
const OLD_THEME_KEY = 'theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function readSavedTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.localStorage.getItem(OLD_THEME_KEY) === 'dark' ? 'dark' : null;
  } catch {
    return null; // Storage blocked: follow the device.
  }
}

function saveTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}

const ThemeContext = createContext(undefined);

export const useTheme = () => useContext(ThemeContext);

/**
 * Holds the visitor's light or dark choice and writes it to <html data-theme>.
 *
 * @param {{children: React.ReactNode}} props
 */
export const ThemeProvider = ({ children }) => {
  const [chosen, setChosen] = useState(readSavedTheme);
  const [deviceIsDark, setDeviceIsDark] = useState(() => window.matchMedia(DARK_QUERY).matches);

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const follow = (event) => setDeviceIsDark(event.matches);
    // Safari before 14 has no addEventListener here; it keeps the theme it loaded with.
    query.addEventListener?.('change', follow);
    return () => query.removeEventListener?.('change', follow);
  }, []);

  const theme = chosen ?? (deviceIsDark ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const setTheme = useCallback((next) => {
    saveTheme(next);
    setChosen(next);
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme: () => setTheme(theme === 'light' ? 'dark' : 'light') }),
    [theme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
