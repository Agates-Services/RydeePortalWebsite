import type { PatchRiderBody } from '@/api/riders';
import type { Gender } from '@/api/types';

export type Field = Exclude<keyof PatchRiderBody, 'gender' | 'her'>;
export type Values = Record<Field, string> & { gender: Gender | ''; her: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// rydee-backend stores the 13 digits; staff may type the dashes.
const CNIC = /^(\d{5}-\d{7}-\d|\d{13})$/;
const PHONE = /^(\+\d{10,15}|03\d{9}|923\d{9})$/;

export function validate(v: Values): Partial<Record<keyof Values, string>> {
  const e: Partial<Record<keyof Values, string>> = {};
  if (!v.name.trim()) e.name = 'Enter the full name.';
  if (!PHONE.test(v.phone.replace(/[^\d+]/g, ''))) e.phone = 'Enter a mobile number like 03001234567.';
  if (v.email && !EMAIL.test(v.email)) e.email = 'Enter a valid email address.';
  if (v.cnic && !CNIC.test(v.cnic)) e.cnic = 'Use the format 12345-1234567-1.';
  return e;
}

export function changes(initial: Values, v: Values): PatchRiderBody {
  const out: PatchRiderBody = {};
  for (const k of Object.keys(v) as (keyof Values)[]) {
    const next = typeof v[k] === 'string' ? v[k].trim() : v[k];
    if (next !== initial[k]) Object.assign(out, { [k]: next });
  }
  return out;
}
