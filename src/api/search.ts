import { queryOptions } from '@tanstack/react-query';
import type { AdminSearch } from './admin-types';
import { toCustomer, toRide, toRider } from './adapters';
import { adminRequest } from './client';

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 60;

export const searchKeys = { q: (q: string) => ['search', q] as const };

export const searchQuery = (q: string) =>
  queryOptions({
    queryKey: searchKeys.q(q),
    queryFn: async ({ signal }) => {
      const r = await adminRequest<AdminSearch>('/search', { query: { q }, signal });
      return {
        rides: (r.rides ?? []).map(toRide),
        riders: (r.riders ?? []).map(toRider),
        customers: (r.customers ?? []).map(toCustomer),
      };
    },
    enabled: q.length >= SEARCH_MIN && q.length <= SEARCH_MAX,
  });
