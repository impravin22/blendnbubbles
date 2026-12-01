import React, { StrictMode } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { callAttendance } from '../../attendanceClient';
import { renderRoute } from '../testPage';
import { shopToday } from './PartnerDay';
import { savePhone } from './phoneStore';
import { distanceFromShop } from './shopDistance';
import StaffPage from './StaffPage';

jest.mock('../../attendanceClient', () => ({ callAttendance: jest.fn() }));
jest.mock('./shopDistance', () => ({ distanceFromShop: jest.fn() }));

const TOKEN = 'ab'.repeat(32);
const ME = {
  ok: true, role: 'staff', name: 'Tara Moon', date: '2026-12-03', dayText: 'Thursday 3 December', isIn: false, inAt: '', outAt: '', isWeeklyOff: false, requests: [], balance: 5, balanceMonth: 'Nov', notice: [2, 7, 15],
};
const person = (extra) => ({
  id: 'DEMO-01', name: 'Tara Moon', isWeeklyOff: false, mark: '', isOdd: false, inAt: '12:02 pm', inWhere: 'at shop', inDistance: 20, outAt: '', outWhere: '', ...extra,
});
const DAY = {
  ok: true, date: '2026-12-03', dayText: 'Thursday 3 December', isOpen: true, isHoliday: false, problem: '', people: [person()], requests: [],
};
const wants = { request: 'AAAA2222', id: 'DEMO-01', name: 'Tara Moon', kind: 'leave', from: '2026-12-05', to: '2026-12-06', madeAt: '', days: 2, warnings: [] };

/** Answers each action from a table; a function gets what was sent. */
function script(answers) {
  callAttendance.mockImplementation(async (action, fields) => {
    const answer = answers[action];
    if (answer === undefined) throw new Error(`unexpected ${action}`);
    return typeof answer === 'function' ? answer(fields) : answer;
  });
}
const sent = (action) => callAttendance.mock.calls.filter(([name]) => name === action).map(([, fields]) => fields);
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const asStaff = () => savePhone({ token: TOKEN, role: 'staff', name: 'Tara Moon' });
const asPartner = () => savePhone({ token: TOKEN, role: 'partner', name: 'First Partner' });
async function signIn() {
  userEvent.type(await screen.findByLabelText('PIN, 6 digits'), '482193');
  await press('Open attendance');
  return screen.findByRole('heading', { name: 'People' });
}

beforeEach(() => {
  window.scrollTo = jest.fn();
  distanceFromShop.mockResolvedValue(20);
});
afterEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
});

describe('signing in', () => {
  test('takes a user and a PIN, then opens the person\'s day', async () => {
    script({ signIn: { ok: true, token: TOKEN, role: 'staff', name: 'Tara Moon' }, me: ME });
    render(<StaffPage />);
    expect(screen.getByRole('heading', { name: 'Sign in' })).toHaveFocus();
    userEvent.type(screen.getByLabelText('User'), ' bnb-tara ');
    userEvent.type(screen.getByLabelText('PIN'), '48x21');
    // Not a password box, so the browser does not offer to keep the PIN on the phone.
    expect(screen.getByLabelText('PIN')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('PIN')).toHaveClass('st-pin');
    await press('Sign in');
    expect(await screen.findByRole('heading', { name: 'Hello, Tara Moon' })).toBeInTheDocument();
    expect(sent('signIn')).toEqual([{ user: 'bnb-tara', pin: '4821' }]);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('4821');
  });

  test('needs both before it asks anything', async () => {
    script({});
    render(<StaffPage />);
    await press('Sign in');
    expect(screen.getByRole('status')).toHaveTextContent('Type your user and your whole PIN.');
    expect(callAttendance).not.toHaveBeenCalled();
  });

  test.each(['wrong_sign_in', 'bad_request'])('a wrong user or PIN (%s) is not told apart, and clears the PIN', async (code) => {
    script({ signIn: { ok: false, code } });
    render(<StaffPage />);
    userEvent.type(screen.getByLabelText('User'), 'wrong');
    userEvent.type(screen.getByLabelText('PIN'), '4821');
    await press('Sign in');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('That user and PIN do not match.'));
    expect(screen.getByLabelText('PIN')).toHaveValue('');
  });

  test('says so when check-in is not set up', async () => {
    script({ signIn: { ok: false, code: 'disabled' } });
    render(<StaffPage />);
    userEvent.type(screen.getByLabelText('User'), 'BNB-TARA');
    userEvent.type(screen.getByLabelText('PIN'), '4821');
    await press('Sign in');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Check-in is not set up yet.'));
  });
});

describe('a member of staff', () => {
  beforeEach(asStaff);

  test('taps in with a PIN and only a distance, never a place', async () => {
    script({ me: ME, tap: { ok: true, kind: 'in', timeText: '12:02 pm', where: 'at shop', isRepeat: false, isWeeklyOff: false } });
    render(<StaffPage />);
    expect(await screen.findByText(/You are not in yet/)).toBeInTheDocument();
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '4821');
    await press('I\'m in');
    expect(await screen.findByText('You are in at 12:02 pm, at the shop.')).toBeInTheDocument();
    expect(sent('tap')).toEqual([{ token: TOKEN, pin: '4821', kind: 'in', distance: 20 }]);
  });

  test('can tap without sharing a location, and is told about a weekly off', async () => {
    distanceFromShop.mockResolvedValue(null);
    script({ me: { ...ME, isWeeklyOff: true }, tap: { ok: true, kind: 'in', timeText: '12:02 pm', where: 'unknown', isRepeat: false, isWeeklyOff: true } });
    render(<StaffPage />);
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '4821{enter}');
    expect(await screen.findByText('You are in at 12:02 pm. Today is your weekly off, so a partner will be asked to approve it.')).toBeInTheDocument();
    expect(sent('tap')[0].distance).toBeNull();
  });

  test('is told how many tries are left, and can try again', async () => {
    script({ me: ME, tap: { ok: false, code: 'wrong_pin', triesLeft: 4 } });
    render(<StaffPage />);
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '0000{enter}');
    await waitFor(() => expect(screen.getByLabelText('PIN, 4 digits')).toHaveAccessibleDescription('Wrong PIN. 4 tries left.'));
    expect(screen.getByLabelText('PIN, 4 digits')).toHaveValue('');
    expect(screen.getByLabelText('PIN, 4 digits')).toHaveFocus();
  });

  test('a short PIN is not sent, and a second press while it is sent does nothing', async () => {
    let answer;
    script({ me: ME, tap: () => new Promise((resolve) => { answer = resolve; }) });
    render(<StaffPage />);
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '48{enter}');
    expect(screen.getByLabelText('PIN, 4 digits')).toHaveAccessibleDescription('Your PIN has 4 digits.');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '21{enter}{enter}');
    await waitFor(() => expect(sent('tap')).toHaveLength(1));
    userEvent.click(screen.getByRole('button', { name: 'Checking' }));
    expect(sent('tap')).toHaveLength(1);
    answer({ ok: true, kind: 'in', timeText: '12:02 pm', where: 'at shop' });
    expect(await screen.findByText(/You are in at 12:02 pm/)).toBeInTheDocument();
  });

  test('once in, is asked only about leaving; once gone, about nothing', async () => {
    script({ me: { ...ME, isIn: true, inAt: '12:02 pm' } });
    const { unmount } = render(<StaffPage />);
    expect(await screen.findByText(/You are in since 12:02 pm/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'I\'m in' })).toBeNull();
    unmount();
    script({ me: { ...ME, inAt: '12:02 pm', outAt: '9:40 pm' } });
    render(<StaffPage />);
    expect(await screen.findByText(/In at 12:02 pm, left at 9:40 pm/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'I\'m leaving' })).toBeNull();
  });

  test('asks for leave with a first and last day', async () => {
    script({ me: ME, request: ({ kind, from, to }) => ({ ok: true, kind, from, to }) });
    render(<StaffPage />);
    await press('Ask for leave');
    userEvent.type(screen.getByLabelText('First day'), '2026-12-20');
    userEvent.type(screen.getByLabelText('Last day'), '2026-12-22');
    await press('Continue');
    userEvent.type(await screen.findByLabelText('PIN, 4 digits'), '4821{enter}');
    expect(await screen.findByText('Asked: leave, Sun 20 Dec to Tue 22 Dec. A partner will decide.')).toBeInTheDocument();
    expect(sent('request')).toEqual([{ token: TOKEN, pin: '4821', kind: 'leave', from: '2026-12-20', to: '2026-12-22' }]);
  });

  test.each([['', '', 'Pick a day.'], ['2026-12-01', '', 'Pick today or a later day.'], ['2026-12-20', '2026-12-18', 'The last day is before the first.']])('leave from "%s" to "%s": %s', async (from, to, problem) => {
    script({ me: ME });
    render(<StaffPage />);
    await press('Ask for leave');
    if (from) userEvent.type(screen.getByLabelText('First day'), from);
    if (to) userEvent.type(screen.getByLabelText('Last day'), to);
    await press('Continue');
    expect(screen.getByLabelText('First day')).toHaveAccessibleDescription(problem);
    expect(sent('request')).toHaveLength(0);
  });

  test.each([[[2, 7, 15], 'Ask 2 days ahead for one day, 7 days for two, 15 days ahead for three or more.'], [[2, 7, null], 'Ask 2 days ahead for one day, 7 days for two.']])('says how far ahead to ask (%p)', async (notice, text) => {
    script({ me: { ...ME, notice } });
    render(<StaffPage />);
    await press('Ask for leave');
    expect(screen.getByText(`${text} One person can be off on a day. A partner decides.`)).toBeInTheDocument();
  });

  test('cancels a request that is waiting', async () => {
    script({ me: { ...ME, requests: [{ request: 'AAAA2222', kind: 'half', from: '2026-12-05', to: '2026-12-05' }] }, cancel: { ok: true } });
    render(<StaffPage />);
    await press('Cancel Half day, Sat 5 Dec');
    userEvent.type(await screen.findByLabelText('PIN, 4 digits'), '4821{enter}');
    expect(await screen.findByText('Request cancelled.')).toBeInTheDocument();
    expect(sent('cancel')).toEqual([{ token: TOKEN, pin: '4821', request: 'AAAA2222' }]);
  });

  test('a phone a partner removed goes back to signing in, with the reason', async () => {
    script({ me: { ok: false, code: 'not_paired' } });
    render(<StaffPage />);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('This phone was signed out.');
    expect(window.localStorage.getItem('bnb-staff-phone')).toBeNull();
  });

  test('without a connection it offers to try again and stays paired', async () => {
    let isUp = false;
    script({ me: () => (isUp ? ME : { ok: false, code: 'offline' }) });
    render(<StaffPage />);
    expect(await screen.findByText(/Check your connection/)).toBeInTheDocument();
    isUp = true;
    await press('Try again');
    expect(await screen.findByText(/You are not in yet/)).toBeInTheDocument();
  });

  test('an unknown balance is not shown as nothing', async () => {
    script({ me: { ...ME, balance: null } });
    render(<StaffPage />);
    expect(await screen.findByText('Leave balance is not known yet.')).toBeInTheDocument();
  });
});

describe('a partner', () => {
  beforeEach(asPartner);
  const session = { ok: true, name: 'First Partner', session: 'cd'.repeat(32), untilText: '1:28 pm' };
  const own = { token: TOKEN, session: session.session };

  test('signs in with six digits and sees who tapped', async () => {
    script({ session, day: DAY });
    render(<StaffPage />);
    await signIn();
    expect(sent('session')).toEqual([{ token: TOKEN, pin: '482193' }]);
    expect(sent('day')).toEqual([{ ...own, date: shopToday() }]);
    expect(screen.getByText('at the shop')).toBeInTheDocument();
    expect(screen.getByText('Open until 1:28 pm.')).toBeInTheDocument();
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(session.session);
  });

  test('approves one person, and reads the day again', async () => {
    script({ session, day: DAY, approve: { ok: true, name: 'Tara Moon', isTrial: false } });
    render(<StaffPage />);
    await signIn();
    await press('Approve Tara Moon as present');
    expect(await screen.findByText('Tara Moon: Present.')).toBeInTheDocument();
    expect(sent('approve')).toEqual([{ ...own, scope: 'person', employee: 'DEMO-01', date: shopToday() }]);
    expect(sent('day')).toHaveLength(2);
  });

  test('approves everyone who is at the shop, not those who are away', async () => {
    const people = [person(), person({ id: 'DEMO-02', name: 'Leo Pearl' }), person({ id: 'DEMO-03', name: 'Mina Cup', inWhere: 'away', inDistance: 2310 })];
    script({ session, day: { ...DAY, people }, approve: { ok: true, approved: ['Tara Moon', 'Leo Pearl'], skipped: [], isTrial: true } });
    render(<StaffPage />);
    await signIn();
    expect(screen.getByText('2.3 km away')).toHaveClass('st-away');
    await press('Approve everyone at the shop (2)');
    expect(await screen.findByText('Present: Tara Moon, Leo Pearl. Trial: the sheet was not changed.')).toBeInTheDocument();
    expect(sent('approve')).toEqual([{ ...own, scope: 'at_shop', date: shopToday() }]);
  });

  test('cannot approve a weekly off, a marked day or an odd cell in one press', async () => {
    const people = [person({ isWeeklyOff: true }), person({ id: 'DEMO-02', name: 'Leo Pearl', mark: 'P' }), person({ id: 'DEMO-03', name: 'Mina Cup', isOdd: true })];
    script({ session, day: { ...DAY, people } });
    render(<StaffPage />);
    await signIn();
    expect(screen.queryByRole('button', { name: /^Approve / })).toBeNull();
  });

  test('changes a mark', async () => {
    script({ session, day: DAY, mark: { ok: true, name: 'Tara Moon', code: 'HD', old: 'P', isTrial: false } });
    render(<StaffPage />);
    await signIn();
    userEvent.selectOptions(screen.getByLabelText('Mark'), 'HD');
    await press('Save mark');
    expect(await screen.findByText('Tara Moon: Half day.')).toBeInTheDocument();
    expect(sent('mark')).toEqual([{ ...own, employee: 'DEMO-01', date: shopToday(), code: 'HD' }]);
  });

  test('a closed month can only be read', async () => {
    script({ session, day: { ...DAY, isOpen: false } });
    render(<StaffPage />);
    await signIn();
    expect(screen.getByText(/This month is closed/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Mark')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Approve / })).toBeNull();
  });

  test('gives a new PIN with its user, and signs phones out only when sure', async () => {
    script({ session, day: DAY, resetPin: { ok: true, user: 'BNB-TARA', pin: '7781' }, revokePhones: { ok: true, removed: 2 } });
    render(<StaffPage />);
    await signIn();
    await press('New PIN');
    expect(await screen.findByText('Tara Moon: user BNB-TARA, new PIN 7781. Tell them now; it is not shown again.')).toBeInTheDocument();
    await press('Sign out phones');
    expect(sent('revokePhones')).toHaveLength(0);
    await press('Yes, sign out their phones');
    expect(await screen.findByText('Tara Moon: 2 phones signed out. They need a new PIN to sign in again.')).toBeInTheDocument();
  });

  test('decides a request, with its warnings', async () => {
    const request = { ...wants, warnings: [{ kind: 'low_balance', balance: 1, days: 2, suggest: 'UL' }] };
    script({ session, day: { ...DAY, requests: [request] }, approve: { ok: true, state: 'approved', code: 'UL' }, decline: { ok: true } });
    render(<StaffPage />);
    await signIn();
    expect(screen.getByText('Balance is 1 day, this takes 2 days.')).toBeInTheDocument();
    await press('Approve as unpaid: Tara Moon, Leave, Sat 5 Dec to Sun 6 Dec');
    expect(await screen.findByText('Approved: Tara Moon, Leave, Sat 5 Dec to Sun 6 Dec.')).toBeInTheDocument();
    expect(sent('approve')).toEqual([{ ...own, scope: 'request', request: 'AAAA2222', code: 'UL' }]);
    await press('Decline: Tara Moon, Leave, Sat 5 Dec to Sun 6 Dec');
    expect(await screen.findByText(/^Declined: Tara Moon/)).toBeInTheDocument();
  });

  test('a worked weekly off can give a day back, or be a moved day off', async () => {
    const request = { ...wants, kind: 'worked_off', to: '2026-12-05', days: 1 };
    script({ session, day: { ...DAY, requests: [request] }, approve: { ok: true, state: 'approved' } });
    render(<StaffPage />);
    await signIn();
    await press('Day off moved: Tara Moon, Worked on weekly off, Sat 5 Dec');
    await screen.findByText(/^Approved: Tara Moon/);
    await press('Approve: Tara Moon, Worked on weekly off, Sat 5 Dec');
    await waitFor(() => expect(sent('approve')).toHaveLength(2));
    expect(sent('approve')).toEqual([{ ...own, scope: 'request', request: 'AAAA2222', code: 'P' }, { ...own, scope: 'request', request: 'AAAA2222' }]);
  });

  test('a request without warnings is approved as it is', async () => {
    script({ session, day: { ...DAY, requests: [wants] }, approve: { ok: true, state: 'approved', code: 'L' } });
    render(<StaffPage />);
    await signIn();
    await press('Approve: Tara Moon, Leave, Sat 5 Dec to Sun 6 Dec');
    await screen.findByText(/^Approved: Tara Moon/);
    expect(sent('approve')).toEqual([{ ...own, scope: 'request', request: 'AAAA2222' }]);
  });

  test('moves between days, never past today', async () => {
    script({ session, day: DAY });
    render(<StaffPage />);
    await signIn();
    userEvent.click(screen.getByRole('button', { name: 'Day after' }));
    expect(sent('day')).toHaveLength(1);
    await press('Day before');
    await waitFor(() => expect(sent('day')).toHaveLength(2));
    expect(sent('day')[1].date < shopToday()).toBe(true);
  });

  test('a session that is over asks for the PIN again, and shows nobody', async () => {
    script({ session, day: DAY, approve: { ok: false, code: 'session_expired' } });
    render(<StaffPage />);
    await signIn();
    await press('Approve Tara Moon as present');
    expect(await screen.findByText('Signed out after ten minutes. Enter your PIN again.')).toBeInTheDocument();
    expect(screen.queryByText('Tara Moon')).toBeNull();
  });

  test('signs out', async () => {
    script({ session, day: DAY, signOut: { ok: true } });
    render(<StaffPage />);
    await signIn();
    await press('Sign out');
    expect(await screen.findByLabelText('PIN, 6 digits')).toBeInTheDocument();
    expect(sent('signOut')).toEqual([own]);
    expect(screen.queryByText('Tara Moon')).toBeNull();
  });

  test('a day that cannot be read offers to try again', async () => {
    let isUp = false;
    script({ session, day: () => (isUp ? DAY : { ok: false, code: 'offline' }) });
    render(<StaffPage />);
    userEvent.type(await screen.findByLabelText('PIN, 6 digits'), '482193{enter}');
    expect(await screen.findByText(/Check your connection/)).toBeInTheDocument();
    isUp = true;
    await press('Try again');
    expect(await screen.findByRole('heading', { name: 'People' })).toBeInTheDocument();
  });
});

/** An answer that waits until it is let go. */
function held() {
  const waiting = [];
  return { answer: () => new Promise((resolve) => { waiting.push(resolve); }), letGo: (index, value) => act(async () => { waiting[index](value); }), count: () => waiting.length };
}

describe('answers that come late', () => {
  const session = { ok: true, name: 'First Partner', session: 'cd'.repeat(32), untilText: '1:28 pm' };

  test('the partner cannot turn the day while something is being written', async () => {
    asPartner();
    const writing = held();
    script({ session, day: DAY, approve: writing.answer });
    render(<StaffPage />);
    await signIn();
    await press('Approve Tara Moon as present');
    userEvent.click(screen.getByRole('button', { name: 'Day before' }));
    expect(sent('day')).toHaveLength(1);
    await writing.letGo(0, { ok: true, name: 'Tara Moon' });
    await waitFor(() => expect(sent('day')).toHaveLength(2));
    expect(sent('day')[1].date).toBe(shopToday());
  });

  test('a slow answer for one day never shows under another', async () => {
    asPartner();
    const reading = held();
    script({ session, day: reading.answer });
    render(<StaffPage />);
    userEvent.type(await screen.findByLabelText('PIN, 6 digits'), '482193{enter}');
    await waitFor(() => expect(reading.count()).toBe(1));
    userEvent.click(screen.getByRole('button', { name: 'Day before' }));
    await waitFor(() => expect(reading.count()).toBe(2));
    await reading.letGo(1, { ...DAY, people: [person({ name: 'Yesterday Person' })] });
    await reading.letGo(0, { ...DAY, people: [person({ name: 'Today Person' })] });
    expect(screen.getByText('Yesterday Person')).toBeInTheDocument();
    expect(screen.queryByText('Today Person')).toBeNull();
  });

  test('an older reading of the day does not undo a newer one', async () => {
    asStaff();
    const reading = held();
    script({ me: reading.answer });
    render(<StaffPage />);
    await waitFor(() => expect(reading.count()).toBe(1));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(reading.count()).toBe(2));
    await reading.letGo(1, { ...ME, isIn: true, inAt: '12:02 pm' });
    await reading.letGo(0, ME);
    expect(screen.getByText(/You are in since 12:02 pm/)).toBeInTheDocument();
  });

  test('Back waits for a PIN that is on its way, and reads the day again', async () => {
    asStaff();
    const tapping = held();
    script({ me: ME, tap: tapping.answer });
    render(<StaffPage />);
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '4821{enter}');
    await screen.findByRole('button', { name: 'Checking' });
    userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('PIN, 4 digits')).toBeInTheDocument();
    await tapping.letGo(0, { ok: false, code: 'offline' });
    const before = sent('me').length;
    await press('Back');
    expect(await screen.findByText(/You are not in yet/)).toBeInTheDocument();
    expect(sent('me')).toHaveLength(before + 1);
  });

  test('a refusal still shows in strict mode', async () => {
    asStaff();
    script({ me: ME, tap: { ok: false, code: 'wrong_pin', triesLeft: 4 } });
    render(<StrictMode><StaffPage /></StrictMode>);
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '0000{enter}');
    await waitFor(() => expect(screen.getByLabelText('PIN, 4 digits')).toHaveAccessibleDescription('Wrong PIN. 4 tries left.'));
  });

  test('news is read out from a place that was already there', async () => {
    asStaff();
    script({ me: ME, tap: { ok: true, kind: 'in', timeText: '12:02 pm', where: 'at shop' } });
    render(<StaffPage />);
    const place = screen.getByRole('status');
    await press('I\'m in');
    userEvent.type(screen.getByLabelText('PIN, 4 digits'), '4821{enter}');
    await waitFor(() => expect(place).toHaveTextContent('You are in at 12:02 pm, at the shop.'));
    expect(place).toBeInTheDocument();
  });

  test('after ten minutes the partner\'s screen empties itself, a new PIN with it', async () => {
    asPartner();
    script({ session, day: DAY, resetPin: { ok: true, user: 'BNB-TARA', pin: '7781' } });
    const timers = jest.spyOn(window, 'setTimeout');
    render(<StaffPage />);
    await signIn();
    await press('New PIN');
    await screen.findByText(/new PIN 7781/);
    const [end] = timers.mock.calls.find(([, wait]) => wait === 600000);
    act(() => end());
    expect(screen.getByText('Signed out after ten minutes. Enter your PIN again.')).toBeInTheDocument();
    expect(screen.queryByText(/7781/)).toBeNull();
    timers.mockRestore();
  });

  test('a browser that will not remember is found out before it signs in', async () => {
    script({});
    const keep = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<StaffPage />);
    userEvent.type(screen.getByLabelText('User'), 'BNB-TARA');
    userEvent.type(screen.getByLabelText('PIN'), '4821');
    await press('Sign in');
    expect(screen.getByRole('status')).toHaveTextContent('This browser will not remember the phone.');
    expect(callAttendance).not.toHaveBeenCalled();
    keep.mockRestore();
  });

  test('a partner taken off the list is told so', async () => {
    asPartner();
    script({ session: { ok: false, code: 'not_active' } });
    render(<StaffPage />);
    userEvent.type(await screen.findByLabelText('PIN, 6 digits'), '482193{enter}');
    await waitFor(() => expect(screen.getByLabelText('PIN, 6 digits')).toHaveAccessibleDescription('You are not on the partner list any more.'));
  });
});

describe('the route', () => {
  test('opens on its own, is kept out of search, and is in no menu', async () => {
    script({});
    document.head.insertAdjacentHTML('beforeend', '<meta name="robots" content="index, follow">');
    renderRoute('/staff');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    expect(document.title).toBe('Staff check-in | Blend N Bubbles');
    expect(screen.queryByRole('contentinfo')).toBeNull();
    document.querySelector('meta[name="robots"]').remove();
  });

  test('no public page links to it', () => {
    renderRoute('/');
    expect(within(document.body).getAllByRole('link').some((link) => /staff/i.test(link.getAttribute('href')))).toBe(false);
  });
});
