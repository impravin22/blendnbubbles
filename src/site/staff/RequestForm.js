import React, { useRef, useState } from 'react';
import { Field, StepTitle } from './parts';
import { noticeText } from './staffText';

/** @returns {string} What is wrong with the days picked, or nothing. */
function dayProblem(from, last, today) {
  if (!from) return 'Pick a day.';
  if (from < today) return 'Pick today or a later day.';
  return last < from ? 'The last day is before the first.' : '';
}

/** Picks the day, or the first and last day, to ask for. */
function RequestForm({ kind, today, notice, onReady, onBack }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [problem, setProblem] = useState('');
  const form = useRef(null);
  const isLeave = kind === 'leave';

  const submit = (event) => {
    event.preventDefault();
    const last = isLeave ? (to || from) : from;
    const found = dayProblem(from, last, today);
    setProblem(found);
    if (found) form.current.querySelector('input').focus();
    else onReady(isLeave ? { kind, from, to: last } : { kind, from });
  };
  return (
    <form className="st-step" ref={form} onSubmit={submit} noValidate>
      <StepTitle>{isLeave ? 'Ask for leave' : 'Ask for a half day'}</StepTitle>
      {isLeave && notice ? <p className="quiet">{noticeText(notice)} One person can be off on a day. A partner decides.</p> : null}
      <Field label={isLeave ? 'First day' : 'Day'} type="date" min={today} value={from} error={problem} onChange={(event) => setFrom(event.target.value)} />
      {isLeave ? <Field label="Last day" hint="Leave empty for one day. Weekly offs in between are not counted." type="date" min={from || today} value={to} onChange={(event) => setTo(event.target.value)} /> : null}
      <div className="st-actions">
        <button className="btn btn-main" type="submit">Continue</button>
        <button className="btn btn-more" type="button" onClick={onBack}>Back</button>
      </div>
    </form>
  );
}

export default RequestForm;
