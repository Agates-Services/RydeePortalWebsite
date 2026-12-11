import { queryOptions } from '@tanstack/react-query';
import type { AdminAuditItem } from './admin-types';
import { toAudit } from './adapters';
import { adminListAll } from './client';

export const auditKeys = { all: ['audit'] as const };

// The backend pages month by month and defaults to the last 30 days.
export const auditApi = {
  list: async (signal?: AbortSignal) => (await adminListAll<AdminAuditItem>('/audit', {}, signal)).map(toAudit),
};

export const auditQuery = () =>
  queryOptions({ queryKey: auditKeys.all, queryFn: ({ signal }) => auditApi.list(signal) });
