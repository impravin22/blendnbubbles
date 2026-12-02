import React, { useState } from 'react';
import { callAttendance } from '../../attendanceClient';
import { Field, StepTitle } from './parts';
import { canRemember, savePhone } from './phoneStore';
import { refusalText } from './staffText';

const WILL_NOT_REMEMBER = 'This browser will not remember the phone. Turn off private browsing, then try again.';

/** Signs one person in on this phone, once, with their user and PIN. */
function SignIn({ say, onSignedIn }) {
  const [user, setUser] = useState('');
  const [pin, setPin] = useState('');
  const [isBusy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    if (!user.trim() || !/^(\d{4}|\d{6})$/.test(pin)) {
      say('Type your user and your whole PIN.', true);
      return;
    }
    if (!canRemember()) {
      say(WILL_NOT_REMEMBER, true);
      return;
    }
    setBusy(true);
    say('Signing in');
    const answer = await callAttendance('signIn', { user: user.trim(), pin });
    if (answer.ok && savePhone(answer)) {
      onSignedIn();
      return;
    }
    setBusy(false);
    setPin('');
    // A user of the wrong shape never reaches the check for a real one.
    const refusal = answer.code === 'bad_request' ? { code: 'wrong_sign_in' } : answer;
    say(answer.ok ? WILL_NOT_REMEMBER : refusalText(refusal), true);
  };
  return (
    <form className="st-step" onSubmit={submit} noValidate>
      <StepTitle>Sign in</StepTitle>
      <p className="quiet">You do this once on each phone. After that only your PIN is asked for.</p>
      <Field label="User" value={user} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} onChange={(event) => setUser(event.target.value)} />
      <Field
        label="PIN"
        className="st-pin"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
      />
      <div className="st-actions">
        <button className="btn btn-main" type="submit" aria-disabled={isBusy || undefined}>{isBusy ? 'Signing in' : 'Sign in'}</button>
      </div>
    </form>
  );
}

export default SignIn;
