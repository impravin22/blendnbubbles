import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TOP_DRINK_NAMES } from '../partnerOrderData';
import { renderRoute } from './testPage';

const renderPage = (slug = 'oh-nails') => renderRoute(`/p/${slug}`);
const addTaro = () => userEvent.click(screen.getByRole('button', { name: 'Add one Royal Taro Mist iced' }));
const sendLink = () => screen.queryByRole('link', { name: /send order on whatsapp/i });
const sendButton = () => screen.queryByRole('button', { name: /send order on whatsapp/i });
const sentMessage = () => decodeURIComponent(sendLink().getAttribute('href').split('?text=')[1]);

test('shows the partner, its code and all ten drinks', () => {
  renderPage();
  expect(screen.getByRole('heading', { level: 1, name: 'Fresh set? Fresh sip.' })).toBeInTheDocument();
  expect(screen.getByText(/^Oh Nails clients get 15% off.*code BNB-OH-NAIL/)).toBeInTheDocument();
  TOP_DRINK_NAMES.forEach((name) => expect(screen.getByRole('heading', { name })).toBeInTheDocument());
});

test('uses copy that fits the kind of venue', () => {
  renderPage('artifice-studio');
  expect(screen.getByRole('heading', { level: 1, name: 'Fresh ink? Cold drink.' })).toBeInTheDocument();
  expect(screen.getByText(/BNB-ARTIFICE/)).toBeInTheDocument();
});

test('cannot send an empty order, and says why', () => {
  renderPage();
  expect(sendLink()).not.toBeInTheDocument();
  userEvent.click(sendButton());
  expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one drink');
  const remove = screen.getByRole('button', { name: 'Remove one Royal Taro Mist iced' });
  expect(remove).toHaveAttribute('aria-disabled', 'true');
  userEvent.click(remove);
  expect(remove).toHaveFocus();
  expect(screen.getByTestId('amount-to-pay')).toHaveTextContent('₹0');
});

test('the message follows the order: once a drink is in, it asks for the name', () => {
  renderPage();
  userEvent.click(sendButton());
  expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one drink');
  addTaro();
  expect(screen.getByRole('alert')).toHaveTextContent('Add your name');
});

test('stops at the most one line can hold', () => {
  renderPage();
  for (let i = 0; i < 25; i += 1) addTaro();
  expect(screen.getByTestId('amount-to-pay')).toHaveTextContent('₹3043');
  expect(screen.getByRole('button', { name: 'Add one Royal Taro Mist iced' })).toHaveAttribute('aria-disabled', 'true');
});

test('asks for a name before sending, and moves to that field', () => {
  renderPage();
  addTaro();
  userEvent.click(sendButton());
  expect(screen.getByRole('alert')).toHaveTextContent('Add your name');
  expect(screen.getByLabelText('Your name')).toHaveFocus();
  expect(screen.getByLabelText('Your name')).toHaveAttribute('aria-invalid', 'true');
  userEvent.type(screen.getByLabelText('Your name'), 'Priya');
  expect(screen.getByRole('alert')).toBeEmptyDOMElement();
});

test('below ₹199 it bills the full price and says how much more gets the discount', () => {
  renderPage();
  addTaro();
  expect(screen.getByTestId('amount-to-pay')).toHaveTextContent('₹179');
  expect(screen.getByText('Add ₹20 more for 15% off.')).toBeInTheDocument();
});

test('a complete order shows the discounted bill and sends it, tagged with the partner', () => {
  renderPage('headliners');
  addTaro();
  addTaro();
  userEvent.type(screen.getByLabelText('Your name'), 'Priya');
  expect(screen.getByTestId('amount-to-pay')).toHaveTextContent('₹304');
  expect(screen.getByText('-₹54')).toBeInTheDocument();
  expect(screen.getByText('You save ₹54.')).toBeInTheDocument();
  expect(screen.queryByText(/more for 15% off/i)).not.toBeInTheDocument();
  expect(sendLink().getAttribute('href').startsWith('https://wa.me/919330697501?text=')).toBe(true);
  expect(sendLink()).toHaveAttribute('rel', expect.stringContaining('noopener'));
  const message = sentMessage();
  expect(message.startsWith('*BNB ORDER · BNB-HEADLINERS*\nPartner: Headliners\nName: Priya')).toBe(true);
  expect(message).toContain('2 x Royal Taro Mist (Cold) = ₹358');
  expect(message).toContain('*To pay: ₹304*');
});

test('carries the note through to the message, and omits it when blank', () => {
  renderPage();
  addTaro();
  userEvent.type(screen.getByLabelText('Your name'), 'Priya');
  expect(sentMessage()).not.toContain('Note:');
  userEvent.type(screen.getByLabelText('Note (optional)'), 'less ice');
  expect(sentMessage()).toContain('Note: less ice');
});

test('keeps a hostile name as text in the link, on one line', () => {
  renderPage();
  addTaro();
  userEvent.type(screen.getByLabelText('Your name'), '"><b>x</b>&text=y');
  expect(sendLink().getAttribute('href').split('text=')).toHaveLength(2);
  expect(sentMessage()).toContain('Name: "><b>x</b>&text=y');
});

test('shows a stepper only for the temperatures a drink is actually sold at', () => {
  renderPage();
  // Cafe Mocha is cold-only on the menu; a hot stepper here would offer a
  // drink the shop does not make.
  expect(screen.getByRole('button', { name: 'Add one Cafe Mocha iced' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add one Cafe Mocha hot' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add one Caramel Boba Coffee hot' })).toBeInTheDocument();
});

test('removing the last drink takes the send link away again', () => {
  renderPage();
  userEvent.type(screen.getByLabelText('Your name'), 'Priya');
  userEvent.click(screen.getByRole('button', { name: 'Add one Cafe Mocha iced' }));
  expect(sendLink()).toBeInTheDocument();
  userEvent.click(screen.getByRole('button', { name: 'Remove one Cafe Mocha iced' }));
  expect(sendLink()).not.toBeInTheDocument();
});
