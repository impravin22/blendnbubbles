import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { COMBOS, PLATFORM_OFFERS } from '../offersData';
import { renderRoute } from './testPage';

const withClipboard = (writeText) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

afterEach(() => { delete navigator.clipboard; });

test('renders every live offer with its terms', () => {
  renderRoute('/offers');
  PLATFORM_OFFERS.forEach((platform) => {
    expect(screen.getByRole('heading', { name: platform.name })).toBeInTheDocument();
    platform.offers.forEach(({ terms }) => expect(screen.getByText(terms)).toBeInTheDocument());
  });
});

test('opens each storefront in a new tab without leaking the referrer', () => {
  renderRoute('/offers');
  PLATFORM_OFFERS.forEach(({ name, link }) => {
    const cta = screen.getByRole('link', { name: `Order on ${name}` });
    expect(cta).toHaveAttribute('href', link);
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});

test('copies a code and says so', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  withClipboard(writeText);
  renderRoute('/offers');
  userEvent.click(screen.getByRole('button', { name: 'Copy code TRYNEW' }));
  expect(await screen.findByText('Copied TRYNEW')).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith('TRYNEW');
  expect(screen.getByRole('button', { name: 'Copy code TRYNEW' })).toHaveTextContent('Copied');
});

test('copying the same code twice is announced twice', async () => {
  withClipboard(jest.fn().mockResolvedValue(undefined));
  renderRoute('/offers');
  const button = screen.getByRole('button', { name: 'Copy code TRYNEW' });
  userEvent.click(button);
  const first = await screen.findByText('Copied TRYNEW');
  userEvent.click(button);
  await waitFor(() => expect(first).not.toBeInTheDocument());
  expect(screen.getByText('Copied TRYNEW')).toBeInTheDocument();
});

test('shows the code again when copying is blocked', async () => {
  withClipboard(jest.fn().mockRejectedValue(new Error('denied')));
  renderRoute('/offers');
  userEvent.click(screen.getByRole('button', { name: 'Copy code BUY1GET1' }));
  expect(await screen.findByText('Could not copy. The code is BUY1GET1.')).toBeInTheDocument();
});

test('says when each list was last checked', () => {
  renderRoute('/offers');
  expect(screen.getByText(/Zomato offers checked on 30 November 2026\. Swiggy offers checked on 30 November 2026\. Combos checked on 30 November 2026\./)).toBeInTheDocument();
});

test('prices the combos', () => {
  renderRoute('/offers');
  COMBOS.forEach(({ name, price }) => {
    expect(within(screen.getByText(name).closest('li')).getByText(`₹${price}`)).toBeInTheDocument(); // eslint-disable-line testing-library/no-node-access
  });
});
