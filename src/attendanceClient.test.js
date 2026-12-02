import { callAttendance } from './attendanceClient';

const URL_KEY = 'REACT_APP_ATTENDANCE_URL';
const before = process.env[URL_KEY];
beforeEach(() => { process.env[URL_KEY] = 'https://script.example/exec'; });
afterAll(() => { if (before === undefined) delete process.env[URL_KEY]; else process.env[URL_KEY] = before; });

const answering = (body, ok = true) => jest.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) });

test('posts plain text, so the browser need not ask the script first', async () => {
  const fetchImpl = answering({ ok: true, name: 'Tara' });
  expect(await callAttendance('tap', { kind: 'in', distance: 20 }, { fetchImpl })).toEqual({ ok: true, name: 'Tara' });
  const [url, request] = fetchImpl.mock.calls[0];
  expect(url).toBe('https://script.example/exec');
  expect(request).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit' });
  expect(JSON.parse(request.body)).toEqual({ action: 'tap', kind: 'in', distance: 20 });
});

test('a PIN never travels in the address', async () => {
  const fetchImpl = answering({ ok: true });
  await callAttendance('tap', { pin: '4821' }, { fetchImpl });
  expect(fetchImpl.mock.calls[0][0]).not.toContain('4821');
});

test('hands on a refusal as the script gave it', async () => {
  const refusal = { ok: false, code: 'wrong_pin', triesLeft: 3 };
  expect(await callAttendance('tap', {}, { fetchImpl: answering(refusal) })).toEqual(refusal);
});

test.each([
  ['the network fails', jest.fn().mockRejectedValue(new Error('down'))],
  ['the server fails', answering({ ok: true }, false)],
  ['the answer is not ours', answering('<html>')],
  ['the answer is nothing', answering(null)],
  ['the answer is not JSON', jest.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new Error('no')) })],
])('answers offline when %s', async (title, fetchImpl) => {
  expect(await callAttendance('me', {}, { fetchImpl })).toEqual({ ok: false, code: 'offline' });
});

test('gives up on a script that never answers', async () => {
  const fetchImpl = (url, { signal }) => new Promise((resolve, reject) => { signal.addEventListener('abort', () => reject(new Error('aborted'))); });
  expect(await callAttendance('me', {}, { fetchImpl, timeoutMs: 5 })).toEqual({ ok: false, code: 'offline' });
});

test('says so when no script is set up, without any call', async () => {
  delete process.env[URL_KEY];
  const fetchImpl = jest.fn();
  expect(await callAttendance('me', {}, { fetchImpl })).toEqual({ ok: false, code: 'disabled' });
  expect(fetchImpl).not.toHaveBeenCalled();
});
