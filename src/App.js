import React, {
  Component, Suspense, lazy, useEffect, useRef,
} from 'react';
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
  // React Router ignores letter case and a trailing slash, so this must too.
  return STAFF_PATHS.includes(pathname.toLowerCase().replace(/\/+$/, ''));
}

/** Reloads the page; apart so tests can replace it. */
export const reload = { now: () => window.location.reload() };

/** Shown when a page's code cannot be fetched, as on a weak connection. */
export class LoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasFailed: false };
  }

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <main className="load-failed">
        <h1>This page did not load</h1>
        <p>Check your connection, then try again.</p>
        <button type="button" onClick={() => reload.now()}>Try again</button>
      </main>
    );
  }
}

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
  return (
    <LoadBoundary>
      <Suspense fallback={<p className="loading" role="status">Loading</p>}>
        {isStaff ? <StaffRoutes /> : <SiteRoutes />}
      </Suspense>
    </LoadBoundary>
  );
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
