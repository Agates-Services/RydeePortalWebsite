import { describe, expect, it } from 'vitest';
import type { Ride } from './types';
import { refundable } from './wallet';

describe('refundable', () => {
  it('is what the customer paid minus earlier refunds', () => {
    const ride = { fare: { amount: 300, currency: 'PKR' }, payment: { fare: 280 }, refunds: { total: 80, count: 2 } };
    expect(refundable(ride as Ride)).toBe(200);
    expect(refundable({ fare: { amount: 300, currency: 'PKR' } } as Ride)).toBe(300);
  });
});
