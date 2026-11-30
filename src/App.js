import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter as Router, useLocation } from 'react-router-dom';
import { ThemeProvider } from './ThemeContext';

const SiteRoutes = lazy(() => import('./site/SiteRoutes'));
const StaffRoutes = lazy(() => import('./StaffRoutes'));

const STAFF_PATHS = Object.freeze(['/play', '/play/football', '/partners']);

/**
 * @param {string} pathname A route.
 * @returns {boolean} Whether the route still uses the previous site's styles.
 */
export function isStaffPath(pathname) {
  return STAFF_PATHS.includes(pathname.replace(/\/+$/, ''));
}

/** Reloads the page; apart so tests can replace it. */
export const reload = { now: () => window.location.reload() };

// Each half of the site brings its own global stylesheet, and a stylesheet
// cannot be unloaded, so crossing between the halves loads a fresh document.
function Halves() {
  const { pathname } = useLocation();
  const isStaff = isStaffPath(pathname);
  const startedAsStaff = useRef(isStaff);
  const crossed = startedAsStaff.current !== isStaff;

  useEffect(() => {
    if (crossed) reload.now();
  }, [crossed]);

  if (crossed) return null;
  return <Suspense fallback={null}>{isStaff ? <StaffRoutes /> : <SiteRoutes />}</Suspense>;
}

function App() {
  return (
    <ThemeProvider>
      <Router>
        <Halves />
      </Router>
    </ThemeProvider>
  );
}

export default App;
