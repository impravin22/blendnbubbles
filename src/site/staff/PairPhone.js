import React, { useState } from 'react';
import { callAttendance } from '../../attendanceClient';
import { Field, StepTitle } from './parts';
import { canRemember, savePhone } from './phoneStore';
import { refusalText } from './staffText';

const WILL_NOT_REMEMBER = 'This browser will not remember the phone. Turn off private browsing, then try again.';

/** Connects this phone to one person, with a partner's code and the person's PIN. */
function PairPhone({ say, onPaired }) {
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [isBusy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    if (!code.trim() || !/^(\d{4}|\d{6})$/.test(pin)) {
      say('Type the code and your whole PIN.', true);
      return;
    }
    if (!canRemember()) {
      say(WILL_NOT_REMEMBER, true);
      return;
    }
    setBusy(true);
    say('Connecting');
    const answer = await callAttendance('pair', { code: code.trim(), pin });
    if (answer.ok && savePhone(answer)) {
      onPaired();
      return;
    }
    setBusy(false);
    setPin('');
    // A code of the wrong shape never reaches the check for a live one.
    const refusal = answer.code === 'bad_request' ? { code: 'bad_code' } : answer;
    say(answer.ok ? WILL_NOT_REMEMBER : refusalText(refusal), true);
  };
  return (
    <form className="st-step" onSubmit={submit} noValidate>
      <StepTitle>Connect your phone</StepTitle>
      <p className="quiet">You do this once. Ask a partner for a code; it works for 15 minutes.</p>
      <Field label="Code" value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} onChange={(event) => setCode(event.target.value)} />
      <Field
        label="Your PIN"
        className="st-pin"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
      />
      <div className="st-actions">
        <button className="btn btn-main" type="submit" aria-disabled={isBusy || undefined}>{isBusy ? 'Connecting' : 'Connect'}</button>
      </div>
    </form>
  );
}

export default PairPhone;
