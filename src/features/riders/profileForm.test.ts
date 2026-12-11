import { describe, expect, it } from 'vitest';
import { changes, validate, type Values } from './profileForm';

const base: Values = {
  name: 'Kashif Mehmood',
  phone: '+923001234567',
  gender: 'm',
  email: '',
  dob: '',
  address: 'Gulberg',
  cnic: '3520212345671',
  license: 'LHR-1',
  vehicle: 'Honda CD 70',
  plate: 'LE21-1234',
  her: false,
};

describe('rider profile form', () => {
  it('sends only the fields that changed, trimmed', () => {
    expect(changes(base, { ...base, plate: ' LE22-9999 ', her: true })).toEqual({ plate: 'LE22-9999', her: true });
    expect(changes(base, base)).toEqual({});
  });

  it('sends a new phone number and gender', () => {
    expect(changes(base, { ...base, phone: ' 03009998888 ', gender: 'f' })).toEqual({
      phone: '03009998888',
      gender: 'f',
    });
  });

  it('accepts local and international mobile numbers only', () => {
    expect(validate({ ...base, phone: '0300 123-4567' })).toEqual({});
    expect(validate({ ...base, phone: '923001234567' })).toEqual({});
    expect(validate({ ...base, phone: '12345' })).toEqual({ phone: expect.any(String) });
    expect(validate({ ...base, phone: '' })).toEqual({ phone: expect.any(String) });
  });

  it('allows clearing an optional field', () => {
    expect(changes(base, { ...base, address: '' })).toEqual({ address: '' });
  });

  it('validates name, email and CNIC with or without dashes', () => {
    expect(validate(base)).toEqual({});
    expect(validate({ ...base, cnic: '35202-1234567-1' })).toEqual({});
    expect(validate({ ...base, name: ' ', email: 'nope', cnic: '35202-123' })).toEqual({
      name: expect.any(String),
      email: expect.any(String),
      cnic: expect.any(String),
    });
  });
});
