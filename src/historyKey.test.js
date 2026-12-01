import { render, screen } from '@testing-library/react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { ensureHistoryKey } from './historyKey';

function Probe() {
  return <p>{useLocation().key}</p>;
}

afterEach(() => window.history.replaceState(null, '', '/'));

test('a first entry gets a key, and React Router uses it', () => {
  window.history.replaceState(null, '', '/');
  ensureHistoryKey();
  const { key } = window.history.state;
  expect(key).toMatch(/^[a-z0-9]+$/);
  render(<BrowserRouter><Probe /></BrowserRouter>);
  expect(screen.getByText(key)).toBeInTheDocument();
  expect(screen.queryByText('default')).not.toBeInTheDocument();
});

test('two landings get different keys', () => {
  window.history.replaceState(null, '', '/');
  ensureHistoryKey();
  const first = window.history.state.key;
  window.history.replaceState(null, '', '/menu');
  ensureHistoryKey();
  expect(window.history.state.key).not.toBe(first);
});

test('keeps what the entry already holds', () => {
  window.history.replaceState({ idx: 3 }, '', '/');
  ensureHistoryKey();
  expect(window.history.state).toMatchObject({ idx: 3, key: expect.any(String) });
  window.history.replaceState({ idx: 3, key: 'mine' }, '', '/');
  ensureHistoryKey();
  expect(window.history.state).toEqual({ idx: 3, key: 'mine' });
});
