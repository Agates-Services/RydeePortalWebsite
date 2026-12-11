import { queryOptions } from '@tanstack/react-query';
import type { AdminDocUpload, AdminReview, AdminRider, AdminRiderDoc, AdminRiderSummary } from './admin-types';
import { docKeyOf, toFeedback, toRider, toRiderDocs } from './adapters';
import { adminListAll, adminPage, adminRequest, ApiError } from './client';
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

export const DOC_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const DOC_MAX_BYTES = 10 * 1024 * 1024;
export const EXTRA_DOC = 'extra';
export const docPathKey = (type: DocumentType) => docKeyOf(type) ?? type;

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
  approveDocument: (id: string, doc: string) =>
    adminRequest<AdminRiderDoc>(`${rider(id)}/documents/${doc}/approve`, { method: 'POST' }),
  rejectDocument: (id: string, doc: string, reason: string) => {
    const reasonCode = DOC_REJECT_CODES[reason] ?? 'other';
    return adminRequest<AdminRiderDoc>(`${rider(id)}/documents/${doc}/reject`, {
      method: 'POST',
      body: { reasonCode, ...(reasonCode === 'other' && reason !== 'Other' && { note: reason }) },
    });
  },
  // Riders cannot upload yet, so staff upload for them; the staff check counts as the review.
  // `doc` is a required doc key, or EXTRA_DOC to add an additional document under `name`.
  uploadDocument: async (id: string, doc: string, file: File, name?: string) => {
    const base = `${rider(id)}/documents`;
    const slot = await adminRequest<AdminDocUpload>(`${base}/${doc}/upload-url`, {
      method: 'POST',
      body: { contentType: file.type, sizeBytes: file.size },
    });
    const put = await fetch(slot.url, { method: slot.method, headers: slot.headers, body: file });
    if (!put.ok) throw new ApiError(put.status, 'UPLOAD_FAILED', 'Upload failed. Try again.');
    const saved = await adminRequest<AdminRiderDoc>(`${base}/${doc}/confirm`, {
      method: 'POST',
      body: { key: slot.key, ...(name && { name }) },
    });
    return adminRequest<AdminRiderDoc>(`${base}/${saved.doc}/approve`, { method: 'POST' });
  },
  deleteDocument: (id: string, doc: string) =>
    adminRequest<AdminRiderDoc>(`${rider(id)}/documents/${doc}`, { method: 'DELETE' }),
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
