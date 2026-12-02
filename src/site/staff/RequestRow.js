import React from 'react';
import { Action } from './parts';
import { daysText, kindText, spanText, warningText } from './staffText';

/** One request on a partner's day, with what to know before deciding. */
function RequestRow({ request, isBusy, act }) {
  const { name, kind, from, to, days, warnings } = request;
  const isLow = warnings.some((warning) => warning.suggest === 'UL');
  const isWorkedOff = kind === 'worked_off';
  const what = `${kindText(kind)}, ${spanText(from, to)}`;
  const approve = (code) => act(
    'approve',
    { scope: 'request', request: request.request, ...(code ? { code } : {}) },
    (answer) => (answer.state === 'approved' ? `Approved: ${name}, ${what}.` : `${name}, ${what}: ${answer.state}.`),
  );
  const decline = () => act('decline', { request: request.request }, () => `Declined: ${name}, ${what}.`);
  return (
    <li className="st-person">
      <p><strong>{name}</strong><br />{what}{kind === 'leave' ? <span className="quiet"> ({daysText(days)})</span> : null}</p>
      {isWorkedOff ? <p className="quiet">Approve gives a day back. If they take another day off this week instead, pick Day off moved and mark W on that day.</p> : null}
      {warnings.length > 0 ? <ul className="st-warn">{warnings.map((warning) => <li key={warning.kind + (warning.date ?? '')}>{warningText(warning)}</li>)}</ul> : null}
      <div className="st-actions">
        <Action isBusy={isBusy} onClick={() => approve(isLow ? 'UL' : undefined)} aria-label={`${isLow ? 'Approve as unpaid' : 'Approve'}: ${name}, ${what}`}>{isLow ? 'Approve as unpaid' : 'Approve'}</Action>
        {isLow ? <Action className="btn btn-more" isBusy={isBusy} onClick={() => approve('L')} aria-label={`Approve as paid: ${name}, ${what}`}>Approve as paid</Action> : null}
        {isWorkedOff ? <Action className="btn btn-more" isBusy={isBusy} onClick={() => approve('P')} aria-label={`Day off moved: ${name}, ${what}`}>Day off moved</Action> : null}
        <Action className="btn btn-more" isBusy={isBusy} onClick={decline} aria-label={`Decline: ${name}, ${what}`}>Decline</Action>
      </div>
    </li>
  );
}

export default RequestRow;
