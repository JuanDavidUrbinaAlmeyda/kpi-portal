import { expect, test } from 'vitest';
import { makeFormat, running } from './format.ts';

// Intl separates with narrow and hard spaces. What matters here is what a person reads.
const read = (text: string) => text.replace(/\s/g, ' ');

test('figures are written in full, in each language’s own way', () => {
  const [en, es] = [makeFormat('en'), makeFormat('es')];
  expect(read(en.value(7444000, 'money'))).toBe('$7,444,000');
  expect(read(es.value(7444000, 'money'))).toBe('US$ 7.444.000');
  expect(read(en.value(0.216, 'percent'))).toBe('21.6%');
  expect(read(es.value(0.216, 'percent')).replace(' ', '')).toBe('21,6%');
  expect(en.value(3.7, 'decimal')).toBe('3.7');
  expect(es.value(3.7, 'decimal')).toBe('3,7');
});

test('a missing figure is a dash, and zero is zero', () => {
  const { value } = makeFormat('en');
  expect(value(null, 'money')).toBe('–');
  expect(value(0, 'money')).toBe('$0');
});

test('a day doesn’t move with the time zone', () => {
  expect(makeFormat('en').day('2026-11-30')).toBe('November 30, 2026');
  expect(makeFormat('es').day('2026-11-30')).toBe('30 de noviembre de 2026');
  expect(makeFormat('en').month(1, 'long')).toBe('January');
});

test('the running total skips the months without a figure', () => {
  expect(running([10, null, 5])).toEqual([10, 10, 15]);
});
