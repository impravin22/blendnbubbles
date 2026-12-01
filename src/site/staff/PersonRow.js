import React, { useId, useState } from 'react';
import { Action } from './parts';
import { MARKS, whereText } from './staffText';

/** When and where someone tapped. A place that is not the shop stands out. */
function Taps({ inAt, inWhere, inDistance, outAt }) {
  if (!inAt && !outAt) return <span className="quiet">No tap</span>;
  const place = inAt ? <span className={inWhere === 'away' ? 'st-away' : undefined}>{whereText(inWhere, inDistance)}</span> : null;
  return <span className="quiet">{inAt ? <>In {inAt}, {place}</> : 'Not tapped in'}{outAt ? `. Left ${outAt}` : ''}</span>;
}

/** What the sheet holds for the day, in a word or two. */
function markText({ mark, isOdd, isWeeklyOff }) {
  if (mark) return MARKS[mark];
  if (isOdd) return 'Something unusual in the sheet';
  return isWeeklyOff ? 'Weekly off, not marked' : 'Not marked';
}

/** Changing a mark, and a person's phones and PIN: kept shut until wanted. */
function PersonMore({ person, date, isOpen, isBusy, act }) {
  const id = useId();
  const [code, setCode] = useState(person.mark || 'P');
  const [isSure, setSure] = useState(false);
  const about = { employee: person.id };
  const removePhones = async () => {
    if (!isSure) {
      setSure(true);
      return;
    }
    setSure(false);
    await act('revokePhones', about, ({ removed }) => `${person.name}: ${removed === 1 ? '1 phone' : `${removed} phones`} removed.`);
  };
  return (
    <div className="st-more">
      {isOpen ? (
        <div className="st-mark">
          <div className="field">
            <label htmlFor={id}>Mark</label>
            <select id={id} value={code} onChange={(event) => setCode(event.target.value)}>
              {Object.entries(MARKS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <Action className="btn btn-more" isBusy={isBusy} onClick={() => act('mark', { ...about, date, code }, (answer) => `${person.name}: ${MARKS[answer.code]}.`)}>Save mark</Action>
        </div>
      ) : null}
      <div className="st-actions">
        <Action className="btn btn-more" isBusy={isBusy} onClick={() => act('issuePairing', about, (answer) => `Code for ${person.name}'s phone: ${answer.code}. It works until ${answer.untilText}.`)}>New phone code</Action>
        <Action className="btn btn-more" isBusy={isBusy} onClick={() => act('resetPin', about, (answer) => `New PIN for ${person.name}: ${answer.pin}. Tell them now; it is not shown again.`)}>New PIN</Action>
        <Action className="btn btn-more" isBusy={isBusy} onClick={removePhones}>{isSure ? 'Yes, remove their phones' : 'Remove phones'}</Action>
      </div>
    </div>
  );
}

/** One person on a partner's day. */
function PersonRow({ person, date, isOpen, isBusy, act }) {
  const canApprove = isOpen && person.mark === '' && !person.isOdd && !person.isWeeklyOff;
  const approve = () => act('approve', { scope: 'person', employee: person.id, date }, () => `${person.name}: Present.`);
  return (
    <li className="st-person">
      <div className="st-line">
        <p><strong>{person.name}</strong><br /><Taps {...person} /></p>
        <p className="st-marked">{markText(person)}</p>
        {canApprove ? <Action isBusy={isBusy} onClick={approve} aria-label={`Approve ${person.name} as present`}>Approve</Action> : null}
      </div>
      <details>
        <summary>More<span className="sr"> for {person.name}</span></summary>
        <PersonMore person={person} date={date} isOpen={isOpen} isBusy={isBusy} act={act} />
      </details>
    </li>
  );
}

export default PersonRow;
