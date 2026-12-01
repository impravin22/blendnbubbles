import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Set only while a visitor's pick differs from the device. Without it the site
// follows the device. The inline script in public/index.html reads the same keys before
// first paint, so keep the two in step.
export const THEME_KEY = 'bnb-theme';

// The previous site wrote 'light' here on every visit, so only 'dark' is a
// real choice worth carrying over.
const OLD_THEME_KEY = 'theme';

// What the browser paints its own bar. public/index.html has the same two.
export const BAR_COLOURS = Object.freeze({ light: '#f9e4db', dark: '#002727' });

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

function forgetTheme() {
  try {
    window.localStorage.removeItem(THEME_KEY);
    window.localStorage.removeItem(OLD_THEME_KEY);
  } catch {
    // Storage blocked: nothing was saved.
  }
}

const ThemeContext = createContext(undefined);

export const useTheme = () => useContext(ThemeContext);

/**
 * Follows the device's light or dark setting, or the visitor's choice for as long
 * as it differs from the device, and writes it to <html data-theme>.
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

  const deviceTheme = deviceIsDark ? 'dark' : 'light';
  const theme = chosen ?? deviceTheme;

  // A choice the device agrees with is no longer needed, so the site follows the device again.
  useEffect(() => {
    if (chosen !== deviceTheme) return;
    forgetTheme();
    setChosen(null);
  }, [chosen, deviceTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    // Each bar colour is tied to the device's setting, so a pick that differs has to replace both.
    document.querySelectorAll('meta[name="theme-color"]').forEach((bar) => bar.setAttribute('content', BAR_COLOURS[theme]));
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
