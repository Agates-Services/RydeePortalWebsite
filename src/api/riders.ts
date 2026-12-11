import { queryOptions } from '@tanstack/react-query';
import type { AdminReview, AdminRider, AdminRiderDoc, AdminRiderSummary } from './admin-types';
import { docKeyOf, toFeedback, toRider, toRiderDocs } from './adapters';
import { adminListAll, adminPage, adminRequest } from './client';
import type { ActivationStatus, DocumentType, Gender, PublicRider } from './types';

export interface CreateRiderBody {
  phone: string;
  name: string;
  her: boolean;
  gender?: Gender;
  cnic?: string;
  license?: string;
}

export interface PatchRiderBody {
  name?: string;
  phone?: string;
  gender?: Gender;
  email?: string;
  address?: string;
  dob?: string;
  vehicle?: string;
  plate?: string;
  cnic?: string;
  license?: string;
  her?: boolean;
}

export const BLOCK_CODES: Record<string, string> = {
  'Repeated cancellations': 'repeated_cancellations',
  'Customer safety report': 'safety_report',
  'Expired licence': 'expired_licence',
  'Payment problem': 'payment_problem',
  Other: 'other',
};

export const DOC_REJECT_CODES: Record<string, string> = {
  'Photo is blurry': 'blurry',
  'Document has expired': 'expired',
  'Name does not match': 'name_mismatch',
  Other: 'other',
};

function toAdminPatch({ vehicle, plate, license, ...rest }: PatchRiderBody, version?: number) {
  const bike = { ...(vehicle !== undefined && { model: vehicle }), ...(plate !== undefined && { plate }) };
  return {
    ...rest,
    ...(license !== undefined && { licenseNo: license }),
    ...(Object.keys(bike).length > 0 && { bike }),
    ...(version !== undefined && { version }),
  };
}

const rider = (id: string) => `/riders/${encodeURIComponent(id)}`;

// rydee-backend pages this list by ?page=N and ignores ?cursor, though it still returns meta.nextCursor.
async function listRiderPages(query: Record<string, string | undefined>, signal?: AbortSignal) {
  const out: AdminRiderSummary[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await adminPage<AdminRiderSummary>('/riders', { ...query, limit: 100, page }, signal);
    out.push(...res.items);
    if (!res.nextCursor) break;
  }
  return out;
}

export const ridersKeys = {
  all: ['riders'] as const,
  list: (status?: ActivationStatus, q = '') => [...ridersKeys.all, 'list', status ?? 'all', q] as const,
  detail: (id: string) => [...ridersKeys.all, 'detail', id] as const,
  feedback: (id: string) => [...ridersKeys.all, 'feedback', id] as const,
  documents: (id: string) => [...ridersKeys.all, 'documents', id] as const,
};

export const ridersApi = {
  list: async (status?: ActivationStatus, signal?: AbortSignal, q?: string) =>
    (await listRiderPages({ status, q: q?.trim() || undefined }, signal)).map(toRider),
  get: async (id: string, signal?: AbortSignal) => toRider(await adminRequest<AdminRider>(rider(id), { signal })),
  create: async ({ name, phone, her, ...extra }: CreateRiderBody): Promise<PublicRider> => {
    const created = toRider(await adminRequest<AdminRider>('/riders', { method: 'POST', body: { name, phone, her } }));
    const rest = Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) as PatchRiderBody;
    return Object.keys(rest).length ? ridersApi.patch(created.userId, rest, created.version) : created;
  },
  patch: async (id: string, body: PatchRiderBody, version?: number) =>
    toRider(await adminRequest<AdminRider>(rider(id), { method: 'PATCH', body: toAdminPatch(body, version) })),
  activate: async (id: string, pin: string) =>
    toRider(await adminRequest<AdminRider>(`${rider(id)}/approve`, { method: 'POST', body: { pin } })),
  resetPin: (id: string, pin: string) =>
    adminRequest<{ ok: true }>(`${rider(id)}/pin`, { method: 'POST', body: { pin } }),
  block: async (id: string, reason: string) =>
    toRider(
      await adminRequest<AdminRider>(`${rider(id)}/block`, {
        method: 'POST',
        body: { reasonCode: BLOCK_CODES[reason] ?? 'other' },
      }),
    ),
  unblock: async (id: string) => toRider(await adminRequest<AdminRider>(`${rider(id)}/unblock`, { method: 'POST' })),
  message: (id: string, text: string) =>
    adminRequest<unknown>(`${rider(id)}/messages`, { method: 'POST', body: { kind: 'message', text } }),
  feedback: async (id: string, signal?: AbortSignal) =>
    (await adminListAll<AdminReview>(`${rider(id)}/reviews`, {}, signal, 200)).map(toFeedback),
  documents: async (id: string, signal?: AbortSignal) =>
    toRiderDocs(await adminRequest<AdminRiderDoc[]>(`${rider(id)}/documents`, { signal })),
  approveDocument: (id: string, type: DocumentType) =>
    adminRequest<AdminRiderDoc>(`${rider(id)}/documents/${docKeyOf(type)}/approve`, { method: 'POST' }),
  rejectDocument: (id: string, type: DocumentType, reason: string) => {
    const reasonCode = DOC_REJECT_CODES[reason] ?? 'other';
    return adminRequest<AdminRiderDoc>(`${rider(id)}/documents/${docKeyOf(type)}/reject`, {
      method: 'POST',
      body: { reasonCode, ...(reasonCode === 'other' && reason !== 'Other' && { note: reason }) },
    });
  },
};

export const ridersQuery = (status?: ActivationStatus, q?: string) =>
  queryOptions({
    queryKey: ridersKeys.list(status, q),
    queryFn: ({ signal }) => ridersApi.list(status, signal, q),
    refetchInterval: 15_000,
  });

export const riderQuery = (id: string) =>
  queryOptions({ queryKey: ridersKeys.detail(id), queryFn: ({ signal }) => ridersApi.get(id, signal) });

export const riderFeedbackQuery = (id: string) =>
  queryOptions({ queryKey: ridersKeys.feedback(id), queryFn: ({ signal }) => ridersApi.feedback(id, signal) });

export const riderDocumentsQuery = (id: string) =>
  queryOptions({ queryKey: ridersKeys.documents(id), queryFn: ({ signal }) => ridersApi.documents(id, signal) });
