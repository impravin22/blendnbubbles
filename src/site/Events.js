import React, { useEffect, useRef, useState } from 'react';
import { CATERING_PACKAGES, CATERING_STEPS, CUP_SIZE_ML } from '../cateringData';
import { EVENTS_EMAIL, PHONE_DISPLAY, PHONE_HREF } from '../config';
import { BOOKING_OPTIONS, PACKAGES, TRUST_MARKERS } from '../corporateData';
import { isEventsEnabled, submitEventRequest } from '../eventsClient';
import { longDate } from '../longDate';
import Icon from './Icon';
import { EMPTY_FORM, EVENT_TYPES, GUEST_BANDS, localTodayIso, validateEventForm } from './eventForm';
import Moments from './Moments';
import { scrollTo } from './media';
import usePageMeta from './usePageMeta';

const KINDS = Object.freeze([
  { value: 'party', label: 'Celebrations' },
  { value: 'work', label: 'Corporate and campus' },
]);

function Celebrations() {
  return (
    <div className="plans">
      {CATERING_PACKAGES.map(({ id, name, guests, cups, includes, popular }) => (
        <div key={id} className={popular ? 'plan best' : 'plan'}>
          <h2>{name}</h2>
          <p className="quiet">{popular ? `${guests}, most booked` : guests}</p>
          <p className="big">{cups} cups</p>
          <ul>{includes.map((line) => <li key={line}><Icon name="check" />{line}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

function Corporate() {
  return (
    <>
      <div className="plans two">
        {BOOKING_OPTIONS.map(({ id, name, tag, cost, body }) => (
          <div key={id} className="plan"><h2>{name}</h2><p className="quiet">{tag}</p><p className="big">{cost}</p><p>{body}</p></div>
        ))}
      </div>
      <div className="sec">
        <h2>Counter sizes</h2>
        <div className="plans even">
          {PACKAGES.map(({ id, fits, cups, detail }) => (
            <div key={id} className="plan"><h3>{fits}</h3><p className="big">{cups} cups</p><p className="quiet">{detail}</p></div>
          ))}
        </div>
      </div>
      <p className="quiet sec">{TRUST_MARKERS.map(({ label, detail }) => `${label} ${detail}.`).join(' ')}</p>
    </>
  );
}

function Field({ id, label, error, wide = false, children }) {
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {children}
      <span className="err" id={`${id}-error`} role="alert">{error}</span>
    </div>
  );
}

function DirectContact() {
  return <><a href={PHONE_HREF}>{PHONE_DISPLAY}</a> or <a href={`mailto:${EVENTS_EMAIL}`}>{EVENTS_EMAIL}</a></>;
}

const FAILURES = Object.freeze({
  error: 'We could not send your request. Your answers are still here: try again in a minute, or use',
  disabled: 'The online form is not live yet. Please use',
});

// What each webhook reply means for the page; anything else is a failure.
const OUTCOMES = Object.freeze({ sent: 'success', disabled: 'disabled' });

function RequestForm({ asksForOrganisation }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  // idle | submitting | success | error | disabled
  const [status, setStatus] = useState('idle');
  // What was sent: the fields stay editable while the request is on its way.
  const [sent, setSent] = useState(EMPTY_FORM);
  const done = useRef(null);
  const submitting = status === 'submitting';

  // The form is replaced by the thank-you, so focus moves to it.
  useEffect(() => {
    if (status === 'success') done.current?.focus();
  }, [status]);

  const setField = (key) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _cleared, ...rest }) => rest);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const found = validateEventForm(form);
    setErrors(found);
    const firstBad = Object.keys(found)[0];
    if (firstBad) {
      // A failure notice left from an earlier try would contradict the new field errors.
      setStatus('idle');
      document.getElementById(`ev-${firstBad}`)?.focus();
      return;
    }
    if (!isEventsEnabled()) {
      setStatus('disabled');
      return;
    }
    setStatus('submitting');
    // An organisation typed before switching back to a celebration is not sent.
    const request = asksForOrganisation ? form : { ...form, org: '' };
    setSent(request);
    const result = await submitEventRequest(request);
    setStatus(OUTCOMES[result.status] ?? 'error');
  };

  const bind = (key) => ({
    id: `ev-${key}`,
    name: key,
    value: form[key],
    onChange: setField(key),
    'aria-invalid': errors[key] ? 'true' : undefined,
    'aria-describedby': `ev-${key}-error`,
  });

  if (status === 'success') {
    return (
      <div className="stackd" role="status">
        <h3 ref={done} tabIndex={-1}>Request received</h3>
        <p>Thanks, {sent.name.trim().split(/\s+/)[0]}. We have your request for {longDate(sent.eventDate)} and will reply within 24 hours with a menu and a quote.</p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field id="ev-name" label="Name" error={errors.name}><input type="text" autoComplete="name" maxLength={120} required {...bind('name')} /></Field>
      <Field id="ev-phone" label="Phone number" error={errors.phone}><input type="tel" inputMode="tel" autoComplete="tel" maxLength={40} required {...bind('phone')} /></Field>
      <Field id="ev-email" label="Email" error={errors.email}><input type="email" autoComplete="email" maxLength={200} required {...bind('email')} /></Field>
      {asksForOrganisation ? (
        <Field id="ev-org" label="Organisation (optional)"><input type="text" autoComplete="organization" maxLength={160} {...bind('org')} /></Field>
      ) : null}
      <Field id="ev-eventType" label="Event type" error={errors.eventType}>
        <select required {...bind('eventType')}>
          <option value="">Choose one</option>
          {EVENT_TYPES.map((type) => <option key={type}>{type}</option>)}
        </select>
      </Field>
      <Field id="ev-eventDate" label="Event date" error={errors.eventDate}><input type="date" min={localTodayIso()} required {...bind('eventDate')} /></Field>
      <Field id="ev-guests" label="Guests, roughly" error={errors.guests}>
        <select required {...bind('guests')}>
          <option value="">Choose one</option>
          {GUEST_BANDS.map((band) => <option key={band}>{band}</option>)}
        </select>
      </Field>
      <Field id="ev-message" label="Tell us more (optional)" wide><textarea maxLength={2000} {...bind('message')} /></Field>
      {/* Honeypot: people never see it, bots fill it. */}
      <div className="trap" aria-hidden="true">
        <label htmlFor="ev-hp">Leave this field empty</label>
        <input id="ev-hp" type="text" name="hp_field" tabIndex={-1} autoComplete="off" value={form.hp} onChange={setField('hp')} />
      </div>
      <div className="wide stackd">
        <button className="btn btn-main" type="submit" aria-disabled={submitting}>{submitting ? 'Sending your request' : 'Send event request'}</button>
        <p className="sm quiet">We only use these details to reply about your event.</p>
        {FAILURES[status] ? <p className="note" role="alert">{FAILURES[status]} <DirectContact />.</p> : null}
        <span className="sr" role="status">{submitting ? 'Sending your request' : ''}</span>
      </div>
    </form>
  );
}

function Events() {
  const [kind, setKind] = useState('party');
  const ask = useRef(null);
  const askTitle = useRef(null);
  usePageMeta({
    title: 'Events | Blend N Bubbles, Kolkata',
    description: 'Book a live bubble tea counter for birthdays, weddings, college fests and offices in Kolkata: 50 to 200 cups, with set-up and clean-up included.',
    path: '/events',
  });

  const goToForm = () => {
    scrollTo(ask.current);
    askTitle.current?.focus({ preventScroll: true });
  };

  return (
    <div className="page">
      <div className="wrap">
        <div className="lead-in">
          <div className="stackd">
            <h1 tabIndex={-1}>We bring the counter to you</h1>
            <p className="lead">A live bubble tea counter, shaken in front of your guests.</p>
            <div className="row">
              <button className="btn btn-main" type="button" onClick={goToForm}>Request an event</button>
              <a className="btn btn-more" href={PHONE_HREF}><Icon name="phone" />{PHONE_DISPLAY}</a>
            </div>
          </div>
          <img data-morph="cup" src="/site/cup-cold.webp" alt="Two cold cups of milk tea with the new mark and the mascot" width="1536" height="1024" />
        </div>
        <fieldset className="seg kind">
          <legend className="sr">Kind of event</legend>
          {KINDS.map(({ value, label }) => (
            <label key={value}>
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        {kind === 'party' ? <Celebrations /> : <Corporate />}
        <p className="quiet sec">Every cup is {CUP_SIZE_ML} ml. Set-up and clean-up included.</p>
        <Moments />
        <div className="sec">
          <h2>Three steps to your counter</h2>
          <ol className="how">
            {CATERING_STEPS.map(({ id, title, body }) => <li key={id}><h3>{title}</h3><p className="quiet">{body}</p></li>)}
          </ol>
        </div>
        <div className="sec ask" ref={ask}>
          <div className="stackd">
            <h2 ref={askTitle} tabIndex={-1}>Request an event</h2>
            <p className="quiet">We reply to every request.</p>
            <div className="facts">
              <p className="fact"><Icon name="phone" /><a href={PHONE_HREF}>{PHONE_DISPLAY}</a></p>
              <p className="fact"><Icon name="mail" /><a href={`mailto:${EVENTS_EMAIL}`}>{EVENTS_EMAIL}</a></p>
            </div>
          </div>
          <RequestForm asksForOrganisation={kind === 'work'} />
        </div>
      </div>
    </div>
  );
}

export default Events;
