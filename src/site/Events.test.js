import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATERING_PACKAGES, CATERING_STEPS } from '../cateringData';
import { FSSAI_LICENCE } from '../config';
import { BOOKING_OPTIONS, PACKAGES } from '../corporateData';
import * as eventsClient from '../eventsClient';
import { longDate } from '../longDate';
import { EMPTY_FORM, EVENT_TYPES, GUEST_BANDS, validateEventForm } from './eventForm';
import { renderRoute } from './testPage';

jest.mock('../eventsClient');

// The form refuses past dates, so a fixed date would turn this suite into a
// time bomb. Always book 30 days ahead.
const EVENT_DATE = (() => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
})();

const GOOD = Object.freeze({
  Name: 'Ananya Sen',
  Email: 'ananya@example.com',
  'Phone number': '+91 98301 22334',
  'Event type': 'College fest',
  'Event date': EVENT_DATE,
  'Guests, roughly': '100 to 250',
});

const fill = (changes = {}) => Object.entries({ ...GOOD, ...changes }).forEach(([label, value]) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
});
const submit = () => userEvent.click(screen.getByRole('button', { name: 'Send event request' }));

beforeEach(() => {
  jest.clearAllMocks();
  eventsClient.isEventsEnabled.mockReturnValue(true);
  eventsClient.submitEventRequest.mockResolvedValue({ status: 'sent' });
});

describe('event request form', () => {
  test('empty fields are named one by one, focus goes to the first, nothing is sent', () => {
    renderRoute('/events');
    submit();
    expect(screen.getAllByRole('alert').filter((node) => node.textContent)).toHaveLength(6);
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter your name.');
    expect(eventsClient.submitEventRequest).not.toHaveBeenCalled();
  });

  test.each([
    ['Email', 'not-an-email', /full email address/],
    ['Phone number', '12345', /whole phone number/],
    ['Event date', '2020-01-01', /today onwards/],
  ])('refuses a bad %s', (label, value, message) => {
    renderRoute('/events');
    fill({ [label]: value });
    submit();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
    expect(eventsClient.submitEventRequest).not.toHaveBeenCalled();
  });

  test('a field error clears as soon as the field is corrected', () => {
    renderRoute('/events');
    submit();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'A' } });
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
  });

  test('sends the request and thanks the sender by first name', async () => {
    renderRoute('/events');
    fill();
    submit();
    const done = await screen.findByRole('heading', { name: 'Request received' });
    expect(done).toHaveFocus();
    expect(screen.getByText(new RegExp(`Thanks, Ananya\\..*${longDate(EVENT_DATE)}`))).toBeInTheDocument();
    expect(eventsClient.submitEventRequest).toHaveBeenCalledTimes(1);
    expect(eventsClient.submitEventRequest.mock.calls[0][0]).toMatchObject({ name: 'Ananya Sen', eventType: 'College fest', guests: '100 to 250' });
  });

  test.each([['unavailable'], ['invalid']])('keeps the answers and shows direct contact on an %s reply', async (status) => {
    eventsClient.submitEventRequest.mockResolvedValue({ status });
    renderRoute('/events');
    fill();
    submit();
    expect(await screen.findByText(/could not send your request/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Ananya Sen');
    expect(screen.getByRole('button', { name: 'Send event request' })).toBeEnabled();
  });

  test('clears a stale failure notice when the next try has a field error', async () => {
    eventsClient.submitEventRequest.mockResolvedValue({ status: 'unavailable' });
    renderRoute('/events');
    fill();
    submit();
    await screen.findByText(/could not send your request/i);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } });
    submit();
    expect(screen.getByText('Enter your name.')).toBeInTheDocument();
    expect(screen.queryByText(/could not send your request/i)).not.toBeInTheDocument();
  });

  test('points to phone and email when no webhook is configured', () => {
    eventsClient.isEventsEnabled.mockReturnValue(false);
    renderRoute('/events');
    fill();
    submit();
    expect(screen.getByText(/online form is not live yet/i)).toHaveAttribute('role', 'alert');
    expect(eventsClient.submitEventRequest).not.toHaveBeenCalled();
  });

  test('sends once, and keeps focus on the button while sending', async () => {
    let finish;
    eventsClient.submitEventRequest.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderRoute('/events');
    fill();
    submit();
    const button = screen.getByRole('button', { name: 'Sending your request' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    userEvent.click(button);
    expect(eventsClient.submitEventRequest).toHaveBeenCalledTimes(1);
    finish({ status: 'sent' });
    expect(await screen.findByRole('heading', { name: 'Request received' })).toBeInTheDocument();
  });

  test('thanks the sender for what was sent, even if fields change while it is on its way', async () => {
    let finish;
    eventsClient.submitEventRequest.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderRoute('/events');
    fill();
    submit();
    fill({ Name: '', 'Event date': '' });
    finish({ status: 'sent' });
    expect(await screen.findByText(new RegExp(`Thanks, Ananya\\..*${longDate(EVENT_DATE)}`))).toBeInTheDocument();
  });

  test('keeps the honeypot out of the accessibility tree and tab order', () => {
    renderRoute('/events');
    const trap = document.getElementById('ev-hp'); // eslint-disable-line testing-library/no-node-access
    expect(trap).toHaveAttribute('tabindex', '-1');
    // A name such as website would be filled by password managers, and the request silently dropped.
    expect(trap).toHaveAttribute('name', 'hp_field');
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull(); // eslint-disable-line testing-library/no-node-access
  });

  test('shows hostile input as text, never as markup', async () => {
    renderRoute('/events');
    fill({ Name: '<img/src=x/onerror=alert(1)>' });
    submit();
    expect(await screen.findByText(/Thanks, <img\/src=x/)).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull(); // eslint-disable-line testing-library/no-node-access
  });
});

describe('kinds of event', () => {
  test('opens on celebrations with every package', () => {
    renderRoute('/events');
    expect(screen.getByLabelText('Celebrations')).toBeChecked();
    CATERING_PACKAGES.forEach(({ name }) => expect(screen.getByRole('heading', { name })).toBeInTheDocument());
    expect(screen.getByText(/most booked/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Organisation (optional)')).not.toBeInTheDocument();
  });

  test('corporate shows both booking routes, every size, the licence and an organisation field', () => {
    renderRoute('/events');
    userEvent.click(screen.getByLabelText('Corporate and campus'));
    BOOKING_OPTIONS.forEach(({ name, cost }) => {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
      expect(screen.getByText(cost)).toBeInTheDocument();
    });
    PACKAGES.forEach(({ fits }) => expect(screen.getByRole('heading', { name: fits })).toBeInTheDocument());
    expect(screen.getByText(new RegExp(`FSSAI licence ${FSSAI_LICENCE}`))).toBeInTheDocument();
    expect(screen.getByLabelText('Organisation (optional)')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: CATERING_PACKAGES[0].name })).not.toBeInTheDocument();
  });

  test('an organisation typed before switching to a celebration is not sent', async () => {
    renderRoute('/events');
    userEvent.click(screen.getByLabelText('Corporate and campus'));
    fill({ 'Organisation (optional)': 'Acme' });
    userEvent.click(screen.getByLabelText('Celebrations'));
    submit();
    await screen.findByRole('heading', { name: 'Request received' });
    expect(eventsClient.submitEventRequest.mock.calls[0][0]).toMatchObject({ name: 'Ananya Sen', org: '' });
  });

  test('an organisation is sent with a corporate request', async () => {
    renderRoute('/events');
    userEvent.click(screen.getByLabelText('Corporate and campus'));
    fill({ 'Organisation (optional)': 'Acme' });
    submit();
    await screen.findByRole('heading', { name: 'Request received' });
    expect(eventsClient.submitEventRequest.mock.calls[0][0]).toMatchObject({ org: 'Acme' });
  });

  test('the request button moves to the form', () => {
    renderRoute('/events');
    userEvent.click(screen.getByRole('button', { name: 'Request an event' }));
    expect(screen.getByRole('heading', { name: 'Request an event' })).toHaveFocus();
  });

  test('renders the steps from data', () => {
    renderRoute('/events');
    CATERING_STEPS.forEach(({ title, body }) => {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(screen.getByText(body)).toBeInTheDocument();
    });
  });
});

describe('validateEventForm', () => {
  test('accepts every event type and guest band offered', () => {
    const base = { ...EMPTY_FORM, name: 'A', phone: '9330697501', email: 'a@example.com', eventDate: EVENT_DATE };
    EVENT_TYPES.forEach((eventType) => GUEST_BANDS.forEach((guests) => {
      expect(validateEventForm({ ...base, eventType, guests })).toEqual({});
    }));
  });

  test('treats spaces alone as empty', () => {
    expect(validateEventForm({ ...EMPTY_FORM, name: '   ' }).name).toBe('Enter your name.');
  });
});
