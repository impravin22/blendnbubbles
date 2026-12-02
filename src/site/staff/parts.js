import React, { useEffect, useId, useRef, useState } from 'react';

/** A step's heading. Each new step is announced by moving focus to it. */
export function StepTitle({ children }) {
  const title = useRef(null);
  useEffect(() => { title.current.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  return <h1 ref={title} tabIndex={-1}>{children}</h1>;
}

/** The one place news appears. It stays in the page while steps change, so it is read out. */
export function News({ text, isError }) {
  return <p className={isError ? 'st-news st-error' : 'st-news'} role="status">{text}</p>;
}

/** A button that can be busy without losing focus. */
export function Action({ isBusy, busyText = 'One moment', className = 'btn btn-main', children, onClick, ...rest }) {
  const press = (event) => {
    if (isBusy) event.preventDefault();
    else onClick?.(event);
  };
  return (
    <button type="button" className={className} aria-disabled={isBusy || undefined} onClick={press} {...rest}>
      {isBusy ? busyText : children}
    </button>
  );
}

/** A labelled box to type or pick in. */
export function Field({ label, hint, error, ...input }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={note ? `${id}-note` : undefined} {...input} />
      {note ? <p id={`${id}-note`} className={error ? 'err' : 'sm quiet'}>{note}</p> : null}
    </div>
  );
}

/**
 * Asks for a PIN, hands it on once, and forgets it.
 *
 * @param {{title: string, lead: (string|undefined), length: number, send: (pin: string) => Promise<?string>,
 *     onBack: (Function|undefined), action: (string|undefined)}} props send answers with what went wrong, or null.
 */
export function PinStep({ title, lead, length, send, onBack, action = 'Continue' }) {
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState('');
  const [isBusy, setBusy] = useState(false);
  const form = useRef(null);
  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => { isGone.current = true; };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    if (pin.length !== length) {
      setProblem(`Your PIN has ${length} digits.`);
      return;
    }
    setBusy(true);
    setProblem('');
    const refusal = await send(pin);
    if (isGone.current || refusal === null) return;
    setBusy(false);
    setPin('');
    setProblem(refusal);
    form.current?.querySelector('input').focus();
  };
  return (
    <form className="st-step" ref={form} onSubmit={submit} noValidate>
      <StepTitle>{title}</StepTitle>
      {lead ? <p className="quiet">{lead}</p> : null}
      <Field
        label={`PIN, ${length} digits`}
        error={problem}
        className="st-pin"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={length}
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
      />
      <div className="st-actions">
        <button className="btn btn-main" type="submit" aria-disabled={isBusy || undefined}>{isBusy ? 'Checking' : action}</button>
        {onBack ? <button className="btn btn-more" type="button" aria-disabled={isBusy || undefined} onClick={() => { if (!isBusy) onBack(); }}>Back</button> : null}
      </div>
    </form>
  );
}
