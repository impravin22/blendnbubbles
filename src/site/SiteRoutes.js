import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import './site.css';
import { MOVED_PATHS } from '../storesData';
import Barrackpore from './Barrackpore';
import BobaTaste from './BobaTaste';
import Events from './Events';
import Home from './Home';
import Loyalty from './Loyalty';
import Menu from './Menu';
import NewTown from './NewTown';
import NotFound from './NotFound';
import Offers from './Offers';
import Order from './Order';
import PartnerOrder from './PartnerOrder';
import SiteLayout from './SiteLayout';
import Stores from './Stores';
import Story from './Story';
import usePageTransition from './usePageTransition';

// Only the people who work here need it, so nobody else downloads it.
const StaffPage = lazy(() => import('./staff/StaffPage'));

/** Every public page, inside the shared header and footer. */
function SiteRoutes() {
  const { location, arrivedBy } = usePageTransition();
  return (
    <Routes location={location}>
      <Route path="/staff" element={<Suspense fallback={<p className="loading" role="status">Loading</p>}><StaffPage /></Suspense>} />
      <Route element={<SiteLayout arrivedBy={arrivedBy} />}>
        <Route path="/" element={<Home />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/order" element={<Order />} />
        <Route path="/offers" element={<Offers />} />
        <Route path="/loyalty" element={<Loyalty />} />
        <Route path="/story" element={<Story />} />
        <Route path="/events" element={<Events />} />
        <Route path="/boba-catcher" element={<BobaTaste />} />
        <Route path="/stores" element={<Stores />} />
        <Route path="/stores/barrackpore" element={<Barrackpore />} />
        <Route path="/stores/new-town" element={<NewTown />} />
        {Object.entries(MOVED_PATHS).map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)}
        <Route path="/p/:slug" element={<PartnerOrder />} />
        {/* /nail was the first, generic nail-studio QR (v1.1.0). Oh Nails is the
            only nail studio partner, so any card already out still lands on an
            order page with a live code. */}
        <Route path="/nail" element={<Navigate to="/p/oh-nails" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default SiteRoutes;
