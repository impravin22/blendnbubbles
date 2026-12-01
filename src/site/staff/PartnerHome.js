import React, { useCallback, useEffect, useState } from 'react';
import { callAttendance } from '../../attendanceClient';
import { PinStep } from './parts';
import PartnerDay from './PartnerDay';
import { refusalText } from './staffText';

const PARTNER_PIN_LENGTH = 6;
const OVER = Object.freeze(['session_expired', 'not_paired']);
// As long as the script keeps a session, so nothing stays on a screen left alone.
const SESSION_MS = 600000;
const TIME_UP = refusalText({ code: 'session_expired' });

/** A partner's side: a PIN opens ten minutes, kept only while the page is open. */
function PartnerHome({ phone, say, onLost }) {
  const [session, setSession] = useState(null);
  const [reason, setReason] = useState('');

  const close = useCallback((why) => {
    say('');
    setReason(why);
    setSession(null);
  }, [say]);
  useEffect(() => {
    if (!session) return undefined;
    const timer = setTimeout(() => close(TIME_UP), SESSION_MS);
    return () => clearTimeout(timer);
  }, [session, close]);

  const open = async (pin) => {
    const answer = await callAttendance('session', { token: phone.token, pin });
    if (answer.code === 'not_paired') {
      onLost(refusalText(answer));
      return null;
    }
    if (answer.code === 'not_active') return 'You are not on the partner list any more.';
    if (!answer.ok) return refusalText(answer);
    setSession({ id: answer.session, untilText: answer.untilText });
    return null;
  };
  /** Does something in the open session; a session that is over asks for the PIN again. */
  const ask = useCallback(async (action, fields) => {
    const answer = await callAttendance(action, { token: phone.token, session: session?.id, ...fields });
    if (!OVER.includes(answer.code)) return answer;
    if (answer.code === 'not_paired') onLost(refusalText(answer));
    else close(TIME_UP);
    return answer;
  }, [phone.token, session, close, onLost]);

  if (!session) {
    return <PinStep key={reason} title={`Hello, ${phone.name}`} lead={reason || 'Your partner PIN opens attendance for ten minutes.'} length={PARTNER_PIN_LENGTH} action="Open attendance" send={open} />;
  }
  const leave = () => {
    // Ended on the script too; if that fails it ends by itself.
    callAttendance('signOut', { token: phone.token, session: session.id });
    close('Signed out.');
  };
  return <PartnerDay ask={ask} say={say} untilText={session.untilText} onLeave={leave} />;
}

export default PartnerHome;
