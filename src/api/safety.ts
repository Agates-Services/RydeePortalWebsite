import { queryOptions } from '@tanstack/react-query';
import type { AdminReport, AdminSos } from './admin-types';
import { toReport, toSos } from './adapters';
import { adminRequest, request } from './client';

const SOS_POLL_MS = 15_000;
const PAST_SOS = 25;
const REPORTS = 100;

export const safetyKeys = {
  all: ['safety'] as const,
  sos: () => [...safetyKeys.all, 'sos'] as const,
  reports: () => [...safetyKeys.all, 'reports'] as const,
};

type SafetyPage<T> = { data: T[]; meta?: { cursor?: string | null } };

// admin-safety pages with meta.cursor rather than the nextCursor the other /admin lists use.
async function activeSos(signal?: AbortSignal) {
  const out: AdminSos[] = [];
  let cursor: string | null = null;
  do {
    const page: SafetyPage<AdminSos> = await request<SafetyPage<AdminSos>>('/admin/safety/sos', {
      query: { status: 'active', limit: 100, cursor },
      signal,
    });
    out.push(...page.data);
    cursor = page.meta?.cursor ?? null;
  } while (cursor);
  return out;
}

const sos = (no: string) => `/safety/sos/${encodeURIComponent(no)}`;
const report = (no: string) => `/safety/reports/${encodeURIComponent(no)}`;

export const safetyApi = {
  sos: async (signal?: AbortSignal) => {
    const [active, past] = await Promise.all([
      activeSos(signal),
      request<SafetyPage<AdminSos>>('/admin/safety/sos', { query: { status: 'resolved', limit: PAST_SOS }, signal }),
    ]);
    return [...active, ...past.data].map(toSos);
  },
  reports: async (signal?: AbortSignal) =>
    (await request<SafetyPage<AdminReport>>('/admin/safety/reports', { query: { limit: REPORTS }, signal })).data.map(
      toReport,
    ),
  addNote: async (no: string, text: string) =>
    toSos(await adminRequest<AdminSos>(`${sos(no)}/notes`, { method: 'POST', body: { text } })),
  resolve: async (no: string, note?: string) =>
    toSos(await adminRequest<AdminSos>(`${sos(no)}/resolve`, { method: 'POST', body: note ? { note } : {} })),
  setReportStatus: async (no: string, status: 'reviewing' | 'closed') =>
    toReport(await adminRequest<AdminReport>(`${report(no)}/status`, { method: 'POST', body: { status } })),
  warn: (no: string, text: string) => adminRequest<unknown>(`${report(no)}/warn`, { method: 'POST', body: { text } }),
};

// Staff learn about a new SOS only by polling, so every consumer shares one poll.
export const sosQuery = () =>
  queryOptions({
    queryKey: safetyKeys.sos(),
    queryFn: ({ signal }) => safetyApi.sos(signal),
    refetchInterval: SOS_POLL_MS,
  });

export const reportsQuery = () =>
  queryOptions({ queryKey: safetyKeys.reports(), queryFn: ({ signal }) => safetyApi.reports(signal) });
