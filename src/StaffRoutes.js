import React from 'react';
import { Route, Routes } from 'react-router-dom';
// These pages keep the previous site's styles. App.js never lets them share a
// document with the public pages, so the two stylesheets cannot mix.
import 'bootstrap/dist/css/bootstrap.min.css';
import './index.css';
import './App.css';
import BobaCatcher from './BobaCatcher';
// PenaltyShootout is no longer routed: the World Cup season closed in July 2026
// and /play/football now serves the frozen Hall of Fame. The component is left
// on disk so a future season is a one-line revert; nothing imports it, so it is
// not bundled. Firestore rules also refuse new football scores, which is what
// actually stops the game. See firestore.rules.
import HallOfFame from './HallOfFame';
import Partners from './Partners';

// The sales dashboard (Reports.js) is not routed: the owners asked on
// 30 November 2026 for it not to be on the public site. The code stays on disk,
// nothing imports it, so neither the page nor its client is in the bundle.

/** The shop game, its archive and the partner portal. */
function StaffRoutes() {
  return (
    <Routes>
      <Route path="/play" element={<BobaCatcher />} />
      <Route path="/play/football" element={<HallOfFame />} />
      <Route path="/partners" element={<Partners />} />
    </Routes>
  );
}

export default StaffRoutes;
