import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Action, StepTitle } from './parts';
import PersonRow from './PersonRow';
import RequestRow from './RequestRow';
import { dateText, refusalText } from './staffText';

const DAY_MS = 86400000;
// These end the session, so this screen is about to go.
const OVER = Object.freeze(['session_expired', 'not_paired']);

/** @returns {string} Today where the shop is, as 2026-12-03. */
export function shopToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** @returns {string} Another day, so many days on. */
export function dayAfter(dateKey, days) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** What approving everyone did, in a sentence. */
function approvedText({ approved, skipped, isTrial }) {
  const done = approved.length > 0 ? `Present: ${approved.join(', ')}.` : 'Nobody new to approve.';
  const left = skipped.length > 0 ? ` Left alone: ${skipped.map(({ name }) => name).join(', ')}.` : '';
  return done + left + trialText(isTrial);
}

const trialText = (isTrial) => (isTrial ? ' Trial: the sheet was not changed.' : '');

/** One day for a partner: who tapped, what is marked, and what is being asked for. */
function PartnerDay({ ask, say, untilText, onLeave }) {
  const [date, setDate] = useState(() => shopToday());
  const [day, setDay] = useState(null);
  const [isDown, setDown] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const shown = useRef(date);
  shown.current = date;

  const load = useCallback(async () => {
    const wanted = shown.current;
    const answer = await ask('day', { date: wanted });
    // A slow answer for a day the partner has left is out of date.
    if (wanted !== shown.current || OVER.includes(answer.code)) return;
    setDown(!answer.ok);
    if (answer.ok) setDay(answer);
    else say(refusalText(answer), true);
  }, [ask, say]);
  useEffect(() => {
    setDay(null);
    setDown(false);
    load();
  }, [load, date]);

  /** Does one thing, says what happened, and reads the day again. */
  const act = async (action, fields, told) => {
    if (isBusy) return null;
    setBusy(true);
    const answer = await ask(action, fields);
    if (OVER.includes(answer.code)) return answer;
    if (answer.ok) say(told(answer) + trialText(answer.isTrial));
    else say(refusalText(answer), true);
    if (answer.ok) await load();
    setBusy(false);
    return answer;
  };
  /** Another day, unless something is still being written. */
  const turnTo = (next) => {
    if (isBusy || next > shopToday()) return;
    say('');
    setDate(next);
  };
  const atShop = day ? day.people.filter((person) => person.inWhere === 'at shop' && person.mark === '' && !person.isWeeklyOff) : [];
  const approveAll = () => act('approve', { scope: 'at_shop', date }, (answer) => approvedText({ ...answer, isTrial: false }));
  return (
    <div className="st-step">
      <StepTitle>Attendance</StepTitle>
      <div className="st-day">
        <button className="btn btn-more" type="button" aria-disabled={isBusy || undefined} onClick={() => turnTo(dayAfter(date, -1))}>Day before</button>
        <p><strong>{dateText(date)}</strong>{day?.isHoliday ? <span className="quiet"> Shop holiday</span> : null}</p>
        <button className="btn btn-more" type="button" aria-disabled={isBusy || date >= shopToday() || undefined} onClick={() => turnTo(dayAfter(date, 1))}>Day after</button>
      </div>
      {day?.problem ? <p className="st-error">{day.problem}</p> : null}
      {!day && isDown ? <div className="st-actions"><Action onClick={load}>Try again</Action></div> : null}
      {!day && !isDown ? <p className="quiet">Loading</p> : null}
      {day && !day.isOpen ? <p className="quiet">This month is closed, so marks can only be read.</p> : null}
      {atShop.length > 1 ? (
        <div className="st-actions"><Action isBusy={isBusy} onClick={approveAll}>Approve everyone at the shop ({atShop.length})</Action></div>
      ) : null}
      {day ? (
        <section className="st-block" aria-labelledby="people">
          <h2 id="people">People</h2>
          {day.people.length === 0 ? <p className="quiet">Nobody is on the staff list for this day.</p> : null}
          <ul className="st-list">
            {day.people.map((person) => <PersonRow key={`${date} ${person.id}`} person={person} date={date} isOpen={day.isOpen} isBusy={isBusy} act={act} />)}
          </ul>
        </section>
      ) : null}
      {day ? (
        <section className="st-block" aria-labelledby="requests">
          <h2 id="requests">Requests</h2>
          {day.requests.length === 0 ? <p className="quiet">Nothing is waiting.</p> : null}
          <ul className="st-list">
            {day.requests.map((request) => <RequestRow key={request.request} request={request} isBusy={isBusy} act={act} />)}
          </ul>
        </section>
      ) : null}
      <div className="st-actions st-end">
        <button className="btn btn-more" type="button" onClick={onLeave}>Sign out</button>
        <p className="quiet">Open until {untilText}.</p>
      </div>
    </div>
  );
}

export default PartnerDay;
