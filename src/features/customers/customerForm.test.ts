import { describe, expect, it } from 'vitest';
import type { Customer } from '@/api/types';
import { changedFields, formOf } from './customerForm';

const customer: Customer = {
  userId: 'c1',
  name: 'Sana',
  phone: '+923005550001',
  email: 'sana@example.pk',
  status: 'active',
  preferFemale: false,
  joinedAt: '',
  lastActiveAt: null,
  rides: 0,
  spent: 0,
  rating: null,
  blockReason: null,
};

describe('customer edit form', () => {
  it('sends only what changed, trimmed', () => {
    const before = formOf(customer);
    expect(changedFields(before, { ...before, name: ' Sana ', preferFemale: true, address: ' Gulberg ' })).toEqual({
      preferFemale: true,
      address: 'Gulberg',
    });
  });

  it('sends an empty string to clear a field and nothing for an untouched language', () => {
    const before = formOf(customer);
    expect(before.language).toBe('en');
    expect(changedFields(before, { ...before, email: '' })).toEqual({ email: '' });
  });
});
