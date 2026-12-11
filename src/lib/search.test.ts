import { describe, expect, it } from 'vitest';
import { matchesSearch } from './search';

describe('matchesSearch', () => {
  it('matches everything for a blank query', () => {
    expect(matchesSearch(undefined, {})).toBe(true);
    expect(matchesSearch('   ', { text: ['x'] })).toBe(true);
  });

  it('matches text case-insensitively and ignores spaces and dashes', () => {
    expect(matchesSearch('ali', { text: ['Ali Raza'] })).toBe(true);
    expect(matchesSearch('3520212345671', { text: ['35202-1234567-1'] })).toBe(true);
    expect(matchesSearch('bilal', { text: ['Ali Raza', undefined] })).toBe(false);
  });

  it('matches phones across local and E.164 forms', () => {
    expect(matchesSearch('0300 555', { phones: ['+923005550001'] })).toBe(true);
    expect(matchesSearch('+92300555', { phones: ['03005550001'] })).toBe(true);
    expect(matchesSearch('0311', { phones: ['+923005550001'] })).toBe(false);
  });
});
