import { queryOptions } from '@tanstack/react-query';
import type { AdminCustomer, AdminCustomerStats, AdminCustomerSummary, AdminStatsRange } from './admin-types';
import { toCustomer } from './adapters';
import { adminListAll, adminRequest, request } from './client';
import type { Customer, CustomerLanguage } from './types';

export interface PatchCustomerBody {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  dob?: string;
  preferFemale?: boolean;
  language?: CustomerLanguage;
}

export type PasswordResetReason = 'forgot' | 'security' | 'other';

export const CUSTOMER_BLOCK_CODES: Record<string, string> = {
  'Abusive to riders': 'abusive',
  'Repeated no-shows': 'no_shows',
  'Payment problem': 'payment_problem',
  'Fake bookings': 'fake_bookings',
  Other: 'other',
};

const customer = (id: string) => `/customers/${encodeURIComponent(id)}`;

export const customersKeys = {
  all: ['customers'] as const,
  list: () => [...customersKeys.all, 'list'] as const,
  detail: (id: string) => [...customersKeys.all, 'detail', id] as const,
  stats: (id: string, range: AdminStatsRange) => [...customersKeys.all, 'stats', id, range] as const,
};

export const customersApi = {
  // rydee-backend lists only active customers unless asked for status=blocked.
  list: async (signal?: AbortSignal): Promise<Customer[]> => {
    const [active, blocked] = await Promise.all([
      adminListAll<AdminCustomerSummary>('/customers', {}, signal),
      adminListAll<AdminCustomerSummary>('/customers', { status: 'blocked' }, signal),
    ]);
    return [...active, ...blocked].map(toCustomer);
  },
  get: async (id: string, signal?: AbortSignal) =>
    toCustomer(await adminRequest<AdminCustomer>(customer(id), { signal })),
  stats: (id: string, range: AdminStatsRange, signal?: AbortSignal) =>
    adminRequest<AdminCustomerStats>(`${customer(id)}/stats`, { query: { range }, signal }),
  patch: async (id: string, body: PatchCustomerBody, version?: number) =>
    toCustomer(await adminRequest<AdminCustomer>(customer(id), { method: 'PATCH', body: { ...body, version } })),
  // Blocking never cancels a live ride; the backend names it so staff can.
  block: async (id: string, reason: string, note?: string) => {
    const res = await request<{ data: AdminCustomer; meta?: { liveRideId?: string } }>(`/admin${customer(id)}/block`, {
      method: 'POST',
      body: { reasonCode: CUSTOMER_BLOCK_CODES[reason] ?? 'other', ...(note && { note }) },
    });
    return { customer: toCustomer(res.data), liveRideId: res.meta?.liveRideId ?? null };
  },
  unblock: async (id: string) =>
    toCustomer(await adminRequest<AdminCustomer>(`${customer(id)}/unblock`, { method: 'POST' })),
  message: (id: string, text: string) =>
    adminRequest<unknown>(`${customer(id)}/messages`, { method: 'POST', body: { kind: 'message', text } }),
  resetPassword: (id: string, reasonCode: PasswordResetReason, note?: string) =>
    adminRequest<{ tempPassword: string; expiresAt: string }>(`${customer(id)}/password-reset`, {
      method: 'POST',
      body: { reasonCode, ...(note && { note }) },
    }),
};

export const customersQuery = () =>
  queryOptions({ queryKey: customersKeys.list(), queryFn: ({ signal }) => customersApi.list(signal) });

export const customerQuery = (id: string) =>
  queryOptions({ queryKey: customersKeys.detail(id), queryFn: ({ signal }) => customersApi.get(id, signal) });

export const customerStatsQuery = (id: string, range: AdminStatsRange) =>
  queryOptions({
    queryKey: customersKeys.stats(id, range),
    queryFn: ({ signal }) => customersApi.stats(id, range, signal),
  });
