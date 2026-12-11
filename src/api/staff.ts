import { queryOptions } from '@tanstack/react-query';
import type {
  AdminAuditItem,
  AdminRole,
  AdminSecurity,
  AdminSession,
  AdminStaff,
  AdminStaffDetail,
  AdminStaffStatus,
} from './admin-types';
import { iso } from './adapters';
import { adminRequest, request } from './client';
import { AREAS, type AreaId } from '@/auth/permissions';

export interface Staff {
  id: string;
  name: string;
  phone: string;
  email: string;
  roleId: string;
  roleName: string;
  status: AdminStaffStatus;
  lastSignInAt: string;
  createdAt: string;
}

export interface StaffAction {
  id: string;
  at: string;
  action: string;
  target: string;
  details: Record<string, unknown>;
}

export interface StaffSession {
  id: string;
  device: string;
  ip: string;
  lastSeenAt: string;
  current: boolean;
}

export interface StaffDetail extends Staff {
  recentActions: StaffAction[];
  sessions: StaffSession[];
}

export interface Role {
  id: string;
  name: string;
  description: string;
  areas: AreaId[];
  builtIn: boolean;
  locked: boolean;
}

export type Security = AdminSecurity;

export interface CreateStaffBody {
  name: string;
  phone: string;
  email?: string;
  roleId: string;
  temporaryPassword: string;
}

export interface PatchStaffBody {
  name?: string;
  email?: string;
  roleId?: string;
}

export interface StaffFilter {
  q?: string;
  roleId?: string;
  status?: AdminStaffStatus;
}

const AREA_IDS = new Set<string>(AREAS.map((a) => a.id));
const PAGE_SIZE = 50;
const one = (id: string) => `/staff/${encodeURIComponent(id)}`;

const toStaff = (s: AdminStaff): Staff => ({
  id: s.id,
  name: s.name ?? '',
  phone: s.phone ?? '',
  email: s.email ?? '',
  roleId: s.roleId ?? '',
  roleName: s.roleName ?? s.roleId ?? '',
  status: s.status,
  lastSignInAt: iso(s.lastSignInAt),
  createdAt: iso(s.createdAt),
});

const toAction = (a: AdminAuditItem): StaffAction => ({
  id: a.id,
  at: iso(a.at),
  action: a.action,
  target: a.objLabel ?? a.objId ?? '',
  details: a.details ?? {},
});

const toSession = (s: AdminSession): StaffSession => ({
  id: s.id,
  device: s.device ?? 'Unknown device',
  ip: s.ip ?? '',
  lastSeenAt: iso(s.lastSeenAt ?? s.createdAt),
  current: s.current,
});

// The backend keeps its own area keys; anything the portal does not know about is dropped
// so a new backend area cannot crash the permission matrix.
const toRole = (r: AdminRole): Role => ({
  id: r.id,
  name: r.name ?? r.id,
  description: r.description ?? '',
  areas: r.areas.filter((a): a is AreaId => AREA_IDS.has(a)),
  builtIn: r.builtIn,
  locked: r.locked,
});

export const staffKeys = {
  all: ['staff'] as const,
  list: (f: StaffFilter) => [...staffKeys.all, 'list', f] as const,
  detail: (id: string) => [...staffKeys.all, 'detail', id] as const,
  roles: ['roles'] as const,
  security: ['security'] as const,
};

export interface StaffList {
  items: Staff[];
  total: number;
  byRole: Record<string, number>;
}

export const staffApi = {
  // /admin/staff pages by page number with a fixed size and reports counts per role
  // over the whole set, so the page reads meta instead of counting rows itself.
  list: async (filter: StaffFilter = {}, signal?: AbortSignal): Promise<StaffList> => {
    const items: Staff[] = [];
    let total = 0;
    let byRole: Record<string, number> = {};
    for (let page = 1; ; page++) {
      const res = await request<{
        data: AdminStaff[];
        meta?: { total?: number; counts?: { byRole?: Record<string, number> } };
      }>('/admin/staff', { query: { ...filter, page }, signal });
      items.push(...res.data.map(toStaff));
      total = res.meta?.total ?? items.length;
      byRole = res.meta?.counts?.byRole ?? byRole;
      if (res.data.length < PAGE_SIZE || items.length >= total) break;
    }
    return { items, total, byRole };
  },
  get: async (id: string, signal?: AbortSignal): Promise<StaffDetail> => {
    const d = await adminRequest<AdminStaffDetail>(one(id), { signal });
    return {
      ...toStaff(d),
      recentActions: (d.recentActions ?? []).map(toAction),
      sessions: (d.sessions ?? []).map(toSession),
    };
  },
  create: async (body: CreateStaffBody) => toStaff(await adminRequest<AdminStaff>('/staff', { method: 'POST', body })),
  patch: async (id: string, body: PatchStaffBody) =>
    toStaff(await adminRequest<AdminStaff>(one(id), { method: 'PATCH', body })),
  disable: async (id: string) => toStaff(await adminRequest<AdminStaff>(`${one(id)}/disable`, { method: 'POST' })),
  enable: async (id: string) => toStaff(await adminRequest<AdminStaff>(`${one(id)}/enable`, { method: 'POST' })),
  resetPassword: (id: string, temporaryPassword: string) =>
    adminRequest<{ ok: boolean }>(`${one(id)}/reset-password`, { method: 'POST', body: { temporaryPassword } }),
  // No sessionId signs every device out; one id drops a single sign-in.
  signOut: (id: string, sessionId?: string) =>
    adminRequest<{ signedOut: number }>(`${one(id)}/sign-out`, {
      method: 'POST',
      body: sessionId ? { sessionId } : {},
    }),
  remove: (id: string) => adminRequest<{ ok: boolean }>(one(id), { method: 'DELETE' }),
};

export const rolesApi = {
  list: async (signal?: AbortSignal): Promise<Role[]> =>
    (await adminRequest<{ roles: AdminRole[] }>('/roles', { signal })).roles.map(toRole),
  create: async (body: { name: string; description?: string; copyFrom?: string }) =>
    toRole(await adminRequest<AdminRole>('/roles', { method: 'POST', body })),
  patch: async (id: string, body: { name?: string; description?: string }) =>
    toRole(await adminRequest<AdminRole>(`/roles/${encodeURIComponent(id)}`, { method: 'PATCH', body })),
  setAreas: async (id: string, areas: AreaId[]) =>
    toRole(await adminRequest<AdminRole>(`/roles/${encodeURIComponent(id)}/areas`, { method: 'PUT', body: { areas } })),
  remove: (id: string) => adminRequest<{ ok: boolean }>(`/roles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const securityApi = {
  get: (signal?: AbortSignal) => adminRequest<Security>('/security', { signal }),
  patch: (body: Partial<Omit<Security, 'version'>> & { version: number }) =>
    adminRequest<Security>('/security', { method: 'PATCH', body }),
};

export const staffListQuery = (filter: StaffFilter = {}) =>
  queryOptions({ queryKey: staffKeys.list(filter), queryFn: ({ signal }) => staffApi.list(filter, signal) });

export const staffQuery = (id: string) =>
  queryOptions({ queryKey: staffKeys.detail(id), queryFn: ({ signal }) => staffApi.get(id, signal) });

export const rolesQuery = () =>
  queryOptions({ queryKey: staffKeys.roles, queryFn: ({ signal }) => rolesApi.list(signal) });

export const securityQuery = () =>
  queryOptions({ queryKey: staffKeys.security, queryFn: ({ signal }) => securityApi.get(signal) });
