import type { PatchCustomerBody } from '@/api/customers';
import type { Customer, CustomerLanguage } from '@/api/types';

export const formOf = (c: Customer) => ({
  name: c.name,
  phone: c.phone,
  email: c.email ?? '',
  address: c.address ?? '',
  dob: c.dob ?? '',
  preferFemale: c.preferFemale,
  language: c.language ?? ('en' as CustomerLanguage),
});

export type CustomerForm = ReturnType<typeof formOf>;

export const changedFields = (before: CustomerForm, after: CustomerForm): PatchCustomerBody =>
  Object.fromEntries(
    Object.entries(after)
      .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v] as const)
      .filter(([k, v]) => v !== before[k as keyof CustomerForm]),
  );
