import { expect, it } from 'vitest';
import { generatePin, pinProblem } from './pin';

it('accepts a normal 6-digit PIN', () => {
  expect(pinProblem('482913')).toBeNull();
  expect(pinProblem('012345'.replace('5', '7'))).toBeNull();
});

it('rejects wrong length, letters, repeats and straight runs', () => {
  expect(pinProblem('12345')).toBe('Enter a 6-digit PIN.');
  expect(pinProblem('12a456')).toBe('Enter a 6-digit PIN.');
  expect(pinProblem('777777')).toBe('PIN cannot be all the same digit.');
  expect(pinProblem('123456')).toBe('PIN cannot be a straight run like 123456.');
  expect(pinProblem('987654')).toBe('PIN cannot be a straight run like 123456.');
});

it('generates only valid PINs', () => {
  for (let i = 0; i < 200; i++) expect(pinProblem(generatePin())).toBeNull();
});
