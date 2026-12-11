import { expect, it } from 'vitest';
import { ago, initials, nf, pkr, place } from './format';

it('formats numbers and money', () => {
  expect(nf(1234.6)).toBe('1,235');
  expect(pkr(500)).toBe('PKR 500');
});

it('builds initials from at most two words', () => {
  expect(initials('ali raza khan')).toBe('AR');
});

it('describes elapsed time', () => {
  const now = Date.now();
  expect(ago('en', now - 10_000, now)).toBe('just now');
  expect(ago('en', now - 5 * 60_000, now)).toBe('5 min ago');
});

it('prefers an address over coordinates', () => {
  expect(place({ address: 'Gulberg', lat: 1, lng: 2 })).toBe('Gulberg');
  expect(place({ lat: 31.52041, lng: 74.35872 })).toBe('31.5204, 74.3587');
});
