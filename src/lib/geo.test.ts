import { expect, it } from 'vitest';
import { kmBetween } from './geo';

it('measures great-circle distance in km', () => {
  expect(kmBetween({ lat: 31.5204, lng: 74.3587 }, { lat: 31.5204, lng: 74.3587 })).toBe(0);
  expect(kmBetween({ lat: 31.5204, lng: 74.3587 }, { lat: 24.8607, lng: 67.0011 })).toBeCloseTo(1030, -1);
});
