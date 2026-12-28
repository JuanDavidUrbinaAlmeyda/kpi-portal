import { expect, test } from 'vitest';
import { DICTIONARIES } from './words.ts';

const python = Object.values(import.meta.glob<string>('../../api/app/*.py', { query: '?raw', import: 'default', eager: true })).join('\n');
const found = (pattern: RegExp) => [...new Set([...python.matchAll(pattern)].map((m) => m[1]!))];

const leaves = (value: unknown, path = ''): [string, unknown][] =>
  value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, v]) => leaves(v, `${path}.${key}`)) : [[path, value]];

test('both languages have the same texts, and none is empty', () => {
  const [en, es] = [leaves(DICTIONARIES.en), leaves(DICTIONARIES.es)];
  expect(es.map(([path]) => path)).toEqual(en.map(([path]) => path));
  expect([...en, ...es].filter(([, text]) => text === '')).toEqual([]);
});

test('every error the server can answer has words', () => {
  const codes = found(/Refused\(\d+, "(\w+)"/g);
  expect(codes).toContain('wrong_credentials');
  expect(codes.filter((code) => !DICTIONARIES.en.errors[code])).toEqual([]);
});

test('every reason to set a row aside has words', () => {
  const reasons = found(/set_aside\(\s*rows,.*?"(\w+)",\s*"\w+"\s*,?\s*\)/gs);
  expect(reasons).toContain('bad_date');
  expect(reasons.filter((reason) => !DICTIONARIES.en.lists.reason![reason])).toEqual([]);
});
