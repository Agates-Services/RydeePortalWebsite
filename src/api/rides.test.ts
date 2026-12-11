import { describe, expect, it } from 'vitest';
import { rideFee, riderNet } from './rides';
import type { Ride } from './types';

const ride = (payment: Partial<NonNullable<Ride['payment']>>) =>
  ({
    fare: { amount: 300, currency: 'PKR' },
    payment: { fare: 300, walletApplied: 0, cashDue: 300, currency: 'PKR', ...payment },
  }) as Ride;

describe('ride money', () => {
  it('uses the fee and net recorded at completion', () => {
    const r = ride({ commissionPct: 10, platformFee: 30, riderNet: 270 });
    expect([rideFee(r, 25), riderNet(r, 25)]).toEqual([30, 270]);
  });

  it('falls back to the current commission for rides completed before the breakdown existed', () => {
    const r = ride({});
    expect([rideFee(r, 15), riderNet(r, 15)]).toEqual([45, 255]);
  });
});
