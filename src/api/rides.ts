import { queryOptions } from '@tanstack/react-query';
import { adminListAll, adminRequest, request } from './client';
import { pkDay, toRide } from './adapters';
import type { AdminRide, AdminRideSummary } from './admin-types';
import type { Ride, RideStatus, RidesSummary } from './types';
import { LIVE_STATUSES } from './types';

export interface RideFilters {
  status?: RideStatus[];
  riderId?: string;
  customerId?: string;
  from?: string;
  to?: string;
  q?: string;
}

const LIVE_POLL_MS = 10_000;
const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 31;

export const rideFee = (r: Ride, pct: number) => r.payment?.platformFee ?? Math.round((r.fare.amount * pct) / 100);
export const riderNet = (r: Ride, pct: number) => r.payment?.riderNet ?? r.fare.amount - rideFee(r, pct);

export const ridesKeys = {
  all: ['rides'] as const,
  list: (f: RideFilters) => [...ridesKeys.all, 'list', f] as const,
  detail: (id: string) => [...ridesKeys.all, 'detail', id] as const,
  summary: () => [...ridesKeys.all, 'summary'] as const,
};

function tabOf(status?: RideStatus[]) {
  if (!status?.length) return 'all';
  if (status.every((s) => LIVE_STATUSES.includes(s))) return 'live';
  if (status.length === 1 && status[0] === 'completed') return 'completed';
  if (status.length === 1 && status[0] === 'cancelled') return 'missed';
  return 'all';
}

// The backend reads at most 31 days and defaults to the last 7.
function rangeOf(f: RideFilters) {
  if (!f.from && !f.to) return {};
  const to = f.to ? new Date(f.to) : new Date();
  const earliest = to.getTime() - (MAX_RANGE_DAYS - 1) * DAY_MS;
  const from = f.from ? Math.max(Date.parse(f.from), earliest) : to.getTime() - 6 * DAY_MS;
  return { from: pkDay(from), to: pkDay(to) };
}

const matches = (f: RideFilters) => (r: Ride) => {
  if (f.status?.length && !f.status.includes(r.status)) return false;
  if (f.from && r.createdAt && Date.parse(r.createdAt) < Date.parse(f.from)) return false;
  const q = f.q?.trim().toLowerCase();
  return !q || [r.rideCode, r.customer.name, r.rider?.name].some((x) => x?.toLowerCase().includes(q));
};

async function list(f: RideFilters, signal?: AbortSignal): Promise<Ride[]> {
  const rows = f.riderId
    ? await adminListAll<AdminRideSummary>(`/riders/${encodeURIComponent(f.riderId)}/rides`, {}, signal)
    : f.customerId
      ? await adminListAll<AdminRideSummary>(`/customers/${encodeURIComponent(f.customerId)}/rides`, {}, signal)
      : await adminListAll<AdminRideSummary>('/rides', { tab: tabOf(f.status), ...rangeOf(f) }, signal);
  return rows.map(toRide).filter(matches(f));
}

const getRide = (id: string, signal?: AbortSignal) =>
  adminRequest<AdminRide>(`/rides/${encodeURIComponent(id)}`, { signal }).then(toRide);

const CANCEL_CODES: Record<string, string> = {
  'Customer asked support to cancel': 'customer_asked',
  'Rider has a problem': 'rider_problem',
  'Safety concern': 'safety',
};

export const ridesApi = {
  list,
  get: getRide,
  byCode: (code: string) => getRide(code),
  // Reports, fares and notifications still read this; it moves with those screens.
  summary: (signal?: AbortSignal) => request<RidesSummary>('/rides/summary', { signal }),
  cancel: (id: string, reason?: string) =>
    adminRequest<AdminRide>(`/rides/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body:
        reason && CANCEL_CODES[reason] ? { reasonCode: CANCEL_CODES[reason] } : { reasonCode: 'other', note: reason },
    }).then(toRide),
};

export const ridesQuery = (f: RideFilters = {}, live = false) =>
  queryOptions({
    queryKey: ridesKeys.list(f),
    queryFn: ({ signal }) => ridesApi.list(f, signal),
    refetchInterval: live ? LIVE_POLL_MS : false,
  });

export const liveRidesQuery = () => ridesQuery({ status: LIVE_STATUSES }, true);

export const rideQuery = (id: string) =>
  queryOptions({
    queryKey: ridesKeys.detail(id),
    queryFn: ({ signal }) => ridesApi.get(id, signal),
    refetchInterval: (q) =>
      q.state.data && !['completed', 'cancelled'].includes(q.state.data.status) ? LIVE_POLL_MS : false,
  });

export const ridesSummaryQuery = () =>
  queryOptions({
    queryKey: ridesKeys.summary(),
    queryFn: ({ signal }) => ridesApi.summary(signal),
    refetchInterval: 30_000,
  });
