import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DRINK_CATEGORIES, SIDES, TOPPINGS } from '../menuData';
import { fitsFilter, menuSections } from './Menu';
import { renderRoute } from './testPage';

const shown = () => screen.getByText(/drinks? shown$/).textContent;

test('lists every drink with its price, limited edition first', () => {
  renderRoute('/menu');
  expect(shown()).toBe('42 drinks shown');
  expect(menuSections()[0].title).toBe('Limited edition');
  menuSections().forEach(({ items }) => items.forEach(({ name }) => expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()));
});

test('keeps a category the page order does not know about', () => {
  expect(menuSections().slice(1).map((section) => section.id).sort()).toEqual(DRINK_CATEGORIES.map((c) => c.id).sort());
});

test('search narrows to matching drinks and their categories', () => {
  renderRoute('/menu');
  userEvent.type(screen.getByLabelText('Find a drink'), 'TIRAmisu');
  expect(shown()).toBe('1 drink shown');
  expect(screen.getByRole('heading', { level: 3, name: 'Tiramisu Magic Melt' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Soda/ })).toBeDisabled();
});

test('hot shows only drinks sold hot', () => {
  renderRoute('/menu');
  userEvent.click(screen.getByLabelText('Hot'));
  const hot = DRINK_CATEGORIES.flatMap((c) => c.items).filter((i) => i.hot != null).length;
  expect(shown()).toBe(`${hot} drinks shown`);
});

test('an empty result says what was asked and offers the way back', () => {
  renderRoute('/menu');
  userEvent.type(screen.getByLabelText('Find a drink'), 'mango');
  userEvent.click(screen.getByLabelText('Hot'));
  expect(screen.getByText('No hot drinks match “mango”.')).toBeInTheDocument();
  userEvent.click(screen.getByRole('button', { name: 'Show all drinks' }));
  expect(shown()).toBe('42 drinks shown');
  expect(screen.getByLabelText('Find a drink')).toHaveFocus();
});

test('a search that looks like markup or a pattern is only text', () => {
  renderRoute('/menu');
  userEvent.type(screen.getByLabelText('Find a drink'), '<b>(.*');
  expect(screen.getByText('No drinks match “<b>(.*”.')).toBeInTheDocument();
});

test('lists toppings, sides and the sugar and ice levels', () => {
  renderRoute('/menu');
  [...TOPPINGS, ...SIDES].forEach(({ name, price }) => {
    const row = screen.getAllByRole('listitem').find((item) => item.textContent === `${name}₹${price}`);
    expect(row).toBeDefined();
  });
  expect(screen.getByText('Half, our pick')).toBeInTheDocument();
});

test('a category button scrolls to its section', () => {
  const scrollIntoView = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
  renderRoute('/menu');
  userEvent.click(within(screen.getByRole('navigation', { name: 'Drinks by kind' })).getByRole('button', { name: /^Matcha/ }));
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  delete window.HTMLElement.prototype.scrollIntoView;
});

test.each([
  [{ served: 'all', words: [] }, true],
  [{ served: 'cold', words: ['thai'] }, true],
  [{ served: 'hot', words: [] }, false],
  [{ served: 'all', words: ['thai', 'missing'] }, false],
  [{ served: 'all', words: ['milk'] }, true],
])('fitsFilter %j is %s', (filter, expected) => {
  expect(fitsFilter({ name: 'Thai Sunset', desc: 'Bright', hot: null, cold: 179 }, filter, 'Milk Tea')).toBe(expected);
});
