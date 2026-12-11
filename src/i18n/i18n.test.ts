import { expect, it } from 'vitest';
import { translate } from '.';
import { ur } from './ur';

it('returns the English key and fills variables', () => {
  expect(translate('en', '{n} min ago', { n: 5 })).toBe('5 min ago');
});

it('uses Urdu when available and falls back to English otherwise', () => {
  const [key, value] = Object.entries(ur)[0] ?? ['', ''];
  expect(translate('ur', key)).toBe(value);
  expect(translate('ur', 'zz-missing-key')).toBe('zz-missing-key');
});

it('keeps every placeholder in the Urdu strings', () => {
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const broken = Object.entries(ur).filter(([k, v]) => vars(k).join() !== vars(v).join());
  expect(broken).toEqual([]);
});
