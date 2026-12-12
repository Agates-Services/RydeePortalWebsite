import { queryOptions } from '@tanstack/react-query';
import { toCandidate, toDispatchRequest, toLiveRiders, toRide } from './adapters';
import type {
  AdminCandidate,
  AdminDashboard,
  AdminDispatchBoard,
  AdminDispatchRequest,
  AdminLive,
} from './admin-types';
import { adminRequest, request } from './client';
import type { LiveMap } from './types';

export const LIVE_POLL_MS = 10_000;
const req = (id: string) => `/dispatch/requests/${encodeURIComponent(id)}`;

export const liveKeys = {
  all: ['live'] as const,
  dashboard: () => [...liveKeys.all, 'dashboard'] as const,
  map: () => [...liveKeys.all, 'map'] as const,
  dispatch: () => [...liveKeys.all, 'dispatch'] as const,
  candidates: (id: string) => [...liveKeys.all, 'candidates', id] as const,
};

export const liveApi = {
  dashboard: async (signal?: AbortSignal) => {
    const d = await adminRequest<AdminDashboard>('/dashboard', { signal });
    return { ...d, liveNow: d.liveNow.map(toRide) };
  },
  // meta.truncated: the location read stopped at one page, so some riders are missing this poll.
  map: async (signal?: AbortSignal): Promise<LiveMap & { truncated: boolean }> => {
    const res = await request<{ data: AdminLive; meta?: { truncated?: boolean } }>('/admin/live', { signal });
    return {
      riders: toLiveRiders(res.data.riders),
      rides: res.data.rides.map(toRide),
      requests: res.data.requests.map(toDispatchRequest),
      truncated: res.meta?.truncated === true,
    };
  },
  dispatch: async (signal?: AbortSignal) => {
    const b = await adminRequest<AdminDispatchBoard>('/dispatch', { signal });
    return {
      requests: b.requests.map(toDispatchRequest),
      recentlyMissed: b.recentlyMissed.map(toRide),
      timeoutSec: b.rules.requestTimeoutSec,
    };
  },
  candidates: async (id: string, signal?: AbortSignal) =>
    (await adminRequest<AdminCandidate[]>(`${req(id)}/candidates`, { signal })).map(toCandidate),
  assign: async (id: string, riderId: string) =>
    toDispatchRequest(
      await adminRequest<AdminDispatchRequest>(`${req(id)}/assign`, { method: 'POST', body: { riderId } }),
    ),
  widen: async (id: string) =>
    toDispatchRequest(await adminRequest<AdminDispatchRequest>(`${req(id)}/widen`, { method: 'POST', body: {} })),
  cancel: (id: string) =>
    adminRequest<unknown>(`${req(id)}/cancel`, {
      method: 'POST',
      body: { reasonCode: 'other', note: 'Cancelled from requests queue' },
    }),
};

export type Dashboard = Awaited<ReturnType<typeof liveApi.dashboard>>;

export const dashboardQuery = () =>
  queryOptions({
    queryKey: liveKeys.dashboard(),
    queryFn: ({ signal }) => liveApi.dashboard(signal),
    refetchInterval: 30_000,
  });

export const liveMapQuery = () =>
  queryOptions({
    queryKey: liveKeys.map(),
    queryFn: ({ signal }) => liveApi.map(signal),
    refetchInterval: LIVE_POLL_MS,
  });

export const dispatchQuery = () =>
  queryOptions({
    queryKey: liveKeys.dispatch(),
    queryFn: ({ signal }) => liveApi.dispatch(signal),
    refetchInterval: LIVE_POLL_MS,
  });

export const candidatesQuery = (id: string) =>
  queryOptions({ queryKey: liveKeys.candidates(id), queryFn: ({ signal }) => liveApi.candidates(id, signal) });
