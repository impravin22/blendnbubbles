import React, { useCallback, useState } from 'react';
import { Mark } from '../Logo';
import usePageMeta from '../usePageMeta';
import PairPhone from './PairPhone';
import { News } from './parts';
import PartnerHome from './PartnerHome';
import { forgetPhone, readPhone } from './phoneStore';
import StaffHome from './StaffHome';

/** Staff check-in. Not in any menu: staff open it from a saved link. */
function StaffPage() {
  const [phone, setPhone] = useState(readPhone);
  const [news, setNews] = useState({ text: '', isError: false });
  const say = useCallback((text, isError = false) => setNews({ text, isError }), []);
  usePageMeta({
    title: 'Staff check-in | Blend N Bubbles',
    description: 'Check-in for the people who work at Blend N Bubbles.',
    path: '/staff',
    isIndexed: false,
  });
  const lose = useCallback((reason) => {
    forgetPhone();
    say(reason, true);
    setPhone(null);
  }, [say]);
  const paired = () => {
    say('');
    setPhone(readPhone());
  };
  return (
    <>
      <header className="st-head"><Mark /><p>Staff check-in</p></header>
      <main className="st-main" id="main-content">
        <News {...news} />
        {!phone ? <PairPhone say={say} onPaired={paired} /> : null}
        {phone?.role === 'staff' ? <StaffHome phone={phone} say={say} onLost={lose} /> : null}
        {phone?.role === 'partner' ? <PartnerHome phone={phone} say={say} onLost={lose} /> : null}
      </main>
    </>
  );
}

export default StaffPage;
