import React, { useCallback, useEffect, useRef, useState } from 'react';
import { callAttendance } from '../../attendanceClient';
import { Action, PinStep, StepTitle } from './parts';
import RequestForm from './RequestForm';
import { distanceFromShop } from './shopDistance';
import { daysText, kindText, refusalText, spanText } from './staffText';

const STAFF_PIN_LENGTH = 4;

/** Where the day stands, in a sentence. */
function dayText({ inAt, outAt, isIn, isWeeklyOff }) {
  if (isIn) return `You are in since ${inAt}.`;
  if (outAt) return inAt ? `In at ${inAt}, left at ${outAt}.` : `You left at ${outAt}.`;
  return isWeeklyOff ? 'Today is your weekly off.' : 'You are not in yet.';
}

/** What a tap did, in a sentence. */
function tapText(answer) {
  if (answer.isRepeat) return `You already tapped at ${answer.timeText}.`;
  if (answer.kind === 'out') return `You left at ${answer.timeText}.`;
  const place = answer.where === 'at shop' ? ', at the shop' : '';
  const extra = answer.isWeeklyOff ? ' Today is your weekly off, so a partner will be asked to approve it.' : '';
  return `You are in at ${answer.timeText}${place}.${extra}`;
}

function TimeOff({ me, onAsk, onCancel }) {
  const balance = me.balance === null ? 'Leave balance is not known yet.' : `${daysText(me.balance)} of leave at the end of ${me.balanceMonth}.`;
  return (
    <section className="st-block" aria-labelledby="time-off">
      <h2 id="time-off">Time off</h2>
      <p>{balance}</p>
      <div className="st-actions">
        <button className="btn btn-more" type="button" onClick={() => onAsk('half')}>Ask for a half day</button>
        <button className="btn btn-more" type="button" onClick={() => onAsk('leave')}>Ask for leave</button>
      </div>
      {me.requests.length > 0 ? (
        <ul className="st-list">
          {me.requests.map(({ request, kind, from, to }) => (
            <li key={request}>
              <span>{kindText(kind)}, {spanText(from, to)}<br /><span className="quiet">Waiting for a partner</span></span>
              <button className="btn btn-more" type="button" aria-label={`Cancel ${kindText(kind)}, ${spanText(from, to)}`} onClick={() => onCancel(request)}>Cancel</button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** A member of staff's own day: tap in and out, and ask for time off. */
function StaffHome({ phone, say, onLost }) {
  const [me, setMe] = useState(null);
  const [isDown, setDown] = useState(false);
  const [step, setStep] = useState(null);
  const asked = useRef(0);

  const load = useCallback(async () => {
    asked.current += 1;
    const turn = asked.current;
    const answer = await callAttendance('me', { token: phone.token });
    // Only the latest reading counts: an earlier one may be from before a tap.
    if (turn !== asked.current) return;
    if (answer.code === 'not_paired') {
      onLost(refusalText(answer));
      return;
    }
    setDown(!answer.ok);
    if (answer.ok) setMe(answer);
    else say(refusalText(answer), true);
  }, [phone.token, say, onLost]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  /** Sends something that needs the PIN; answers with what went wrong, or null. */
  const send = (action, fields, told) => async (pin) => {
    const answer = await callAttendance(action, { token: phone.token, pin, ...(typeof fields === 'function' ? await fields() : fields) });
    if (!answer.ok && answer.code === 'not_paired') {
      onLost(refusalText(answer));
      return null;
    }
    if (!answer.ok) return refusalText(answer);
    say(told(answer));
    setStep(null);
    load();
    return null;
  };
  const go = (next) => {
    say('');
    setStep(next);
  };
  // An answer lost on the way may still have counted, so the day is read again.
  const back = () => {
    go(null);
    load();
  };

  if (step?.kind === 'tap') {
    const isOut = step.tap === 'out';
    const fields = async () => ({ kind: step.tap, distance: await distanceFromShop() });
    return (
      <PinStep
        title={isOut ? 'Leaving' : 'Coming in'}
        lead="Your phone may ask to share its location. Only the distance to the shop is sent."
        length={STAFF_PIN_LENGTH}
        action={isOut ? 'I\'m leaving' : 'I\'m in'}
        send={send('tap', fields, tapText)}
        onBack={back}
      />
    );
  }
  if (step?.kind === 'ask') {
    return <RequestForm kind={step.ask} today={me.date} notice={me.notice} onBack={back} onReady={(fields) => go({ kind: 'pin', fields })} />;
  }
  if (step?.kind === 'pin') {
    const told = ({ kind, from, to }) => `Asked: ${kindText(kind).toLowerCase()}, ${spanText(from, to)}. A partner will decide.`;
    return <PinStep title="Send your request" lead={`${kindText(step.fields.kind)}, ${spanText(step.fields.from, step.fields.to ?? step.fields.from)}`} length={STAFF_PIN_LENGTH} action="Send" send={send('request', step.fields, told)} onBack={back} />;
  }
  if (step?.kind === 'cancel') {
    return <PinStep title="Cancel your request" length={STAFF_PIN_LENGTH} action="Cancel it" send={send('cancel', { request: step.request }, () => 'Request cancelled.')} onBack={back} />;
  }
  if (!me) {
    return (
      <div className="st-step">
        <StepTitle>Hello, {phone.name}</StepTitle>
        {isDown ? <div className="st-actions"><Action onClick={load}>Try again</Action></div> : <p className="quiet">Loading your day</p>}
      </div>
    );
  }
  const isDone = Boolean(me.outAt);
  return (
    <div className="st-step">
      <StepTitle>Hello, {me.name}</StepTitle>
      <p className="lead">{me.dayText}. {dayText(me)}</p>
      {isDone ? null : (
        <div className="st-actions">
          {me.isIn ? null : <button className="btn btn-main st-tap" type="button" onClick={() => go({ kind: 'tap', tap: 'in' })}>I&apos;m in</button>}
          <button className={me.isIn ? 'btn btn-main st-tap' : 'btn btn-more'} type="button" onClick={() => go({ kind: 'tap', tap: 'out' })}>I&apos;m leaving</button>
        </div>
      )}
      <TimeOff me={me} onAsk={(ask) => go({ kind: 'ask', ask })} onCancel={(request) => go({ kind: 'cancel', request })} />
    </div>
  );
}

export default StaffHome;
