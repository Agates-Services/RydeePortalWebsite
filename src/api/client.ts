import { useSession } from '@/stores/session';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const isApiError = (e: unknown, code?: string): e is ApiError =>
  e instanceof ApiError && (code === undefined || e.code === code);

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export const apiUrl = (path: string) =>
  `${BASE}${path.startsWith('/v1') || path.startsWith('/admin') ? path : `/v1${path}`}`;

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  auth?: boolean;
}

function withQuery(path: string, query?: Query) {
  if (!query) return path;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as {
      error?: { code?: string; message?: string; details?: Record<string, unknown> };
    };
    return new ApiError(
      res.status,
      body.error?.code ?? 'http-error',
      body.error?.message ?? res.statusText,
      body.error?.details,
    );
  } catch {
    return new ApiError(res.status, 'http-error', res.statusText || `HTTP ${res.status}`);
  }
}

export async function rawRequest(path: string, opts: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, query, signal, auth = true } = opts;
  const headers: Record<string, string> = {};
  const token = useSession.getState().token;
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const res = await fetch(apiUrl(withQuery(path, query)), {
    method,
    headers,
    signal,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });

  if (res.status === 401 && auth && token) useSession.getState().signOut();
  if (!res.ok) {
    const err = await parseError(res);
    if (err.code === 'PASSWORD_CHANGE_REQUIRED') useSession.getState().updateUser({ mustChangePassword: true });
    throw err;
  }
  return res;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await rawRequest(path, opts);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function adminRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await request<{ data: T } | undefined>(`/admin${path}`, opts);
  return res?.data as T;
}

export interface AdminPage<T> {
  items: T[];
  nextCursor: string | null;
  total?: number;
}

type AdminQuery = Record<string, string | number | boolean | undefined | null>;

export async function adminPage<T>(path: string, query?: AdminQuery, signal?: AbortSignal): Promise<AdminPage<T>> {
  const res = await request<{ data: T[]; meta?: { nextCursor?: string | null; total?: number } }>(`/admin${path}`, {
    query,
    signal,
  });
  return { items: res.data, nextCursor: res.meta?.nextCursor ?? null, total: res.meta?.total };
}

// Screens compute counts and KPIs in the browser, so they load every page up to a cap.
export async function adminListAll<T>(path: string, query: AdminQuery = {}, signal?: AbortSignal, cap = 1000) {
  const out: T[] = [];
  let cursor: string | null = null;
  do {
    const page: AdminPage<T> = await adminPage<T>(path, { ...query, limit: 100, cursor }, signal);
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && out.length < cap);
  return out;
}

export async function requestBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  return (await rawRequest(path, { signal })).blob();
}
