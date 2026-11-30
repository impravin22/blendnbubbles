import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import './site.css';
import BobaTaste from './BobaTaste';
import Events from './Events';
import Home from './Home';
import Menu from './Menu';
import NewTown from './NewTown';
import NotFound from './NotFound';
import Offers from './Offers';
import Order from './Order';
import PartnerOrder from './PartnerOrder';
import SiteLayout from './SiteLayout';
import Story from './Story';
import Visit from './Visit';
import usePageTransition from './usePageTransition';

/** Every public page, inside the shared header and footer. */
function SiteRoutes() {
  const { location, arrivedBy } = usePageTransition();
  return (
    <Routes location={location}>
      <Route element={<SiteLayout arrivedBy={arrivedBy} />}>
        <Route path="/" element={<Home />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/order" element={<Order />} />
        <Route path="/offers" element={<Offers />} />
        <Route path="/new-town" element={<NewTown />} />
        <Route path="/story" element={<Story />} />
        <Route path="/events" element={<Events />} />
        <Route path="/boba-catcher" element={<BobaTaste />} />
        <Route path="/visit" element={<Visit />} />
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
