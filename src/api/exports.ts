import type { AdminExport, AdminExportDataset } from './admin-types';
import { adminRequest } from './client';

export type ExportFilters = { status?: string; from?: string; to?: string };

export const exportsApi = {
  create: (dataset: AdminExportDataset, filters: ExportFilters = {}) =>
    adminRequest<AdminExport>('/exports', { method: 'POST', body: { dataset, filters } }),
};
