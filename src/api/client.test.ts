import { afterEach, describe, expect, it, vi } from 'vitest';
import { headerOf, json, mockFetch } from '@/test/fetch';
import { useSession } from '@/stores/session';
import { adminRequest, ApiError, apiUrl, isApiError, request } from './client';

const user = {
  userId: 'u1',
  name: 'Ali',
  phone: '03007654321',
  email: null,
  roleId: 'admin',
  roleName: 'Admin',
  areas: [],
  mustChangePassword: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
  useSession.getState().signOut();
});

describe('apiUrl', () => {
  it('prefixes /v1 once and leaves /admin alone', () => {
    expect(apiUrl('/rides')).toBe('/v1/rides');
    expect(apiUrl('/v1/rides')).toBe('/v1/rides');
    expect(apiUrl('/admin/me')).toBe('/admin/me');
  });
});

describe('request', () => {
  it('sends the bearer token and drops empty query values', async () => {
    useSession.getState().signIn({ token: 'tok', user });
    const fn = mockFetch(json(200, { items: [], nextCursor: null }));
    await request('/rides', { query: { status: 'completed', cursor: undefined, q: '' } });
    expect(fn.mock.calls[0]?.[0]).toBe('/v1/rides?status=completed');
    expect(headerOf(fn, 0, 'Authorization')).toBe('Bearer tok');
    expect(headerOf(fn, 0, 'X-Session-Token')).toBeUndefined();
  });

  it('serialises JSON bodies with a content type', async () => {
    const fn = mockFetch(json(201, { ok: true }));
    await request('/sessions', { method: 'POST', body: { phone: '1' }, auth: false });
    expect(fn.mock.calls[0]?.[1]?.body).toBe('{"phone":"1"}');
    expect(headerOf(fn, 0, 'Content-Type')).toBe('application/json');
  });

  it('returns undefined for 204', async () => {
    mockFetch(new Response(null, { status: 204 }));
    await expect(request('/tokens', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('maps the error envelope to ApiError', async () => {
    mockFetch(json(409, { error: { code: 'settlement-conflict', message: 'Busy', details: { a: 1 } } }));
    const err = await request('/x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(isApiError(err, 'settlement-conflict')).toBe(true);
    expect(err).toMatchObject({ status: 409, message: 'Busy', details: { a: 1 } });
  });

  it('falls back to a generic code when the body is not JSON', async () => {
    mockFetch(new Response('oops', { status: 502, statusText: 'Bad Gateway' }));
    await expect(request('/x')).rejects.toMatchObject({ status: 502, code: 'http-error' });
  });

  it('signs out on 401 because staff sessions cannot refresh', async () => {
    useSession.getState().signIn({ token: 'tok', user });
    const fn = mockFetch(json(401, { error: { code: 'SESSION_EXPIRED', message: 'no' } }));
    await expect(request('/rides')).rejects.toMatchObject({ status: 401 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(useSession.getState().token).toBeNull();
  });

  it('marks the session when the backend demands a password change', async () => {
    useSession.getState().signIn({ token: 'tok', user });
    mockFetch(json(403, { error: { code: 'PASSWORD_CHANGE_REQUIRED', message: 'x', requestId: 'r' } }));
    await expect(adminRequest('/rides')).rejects.toMatchObject({ status: 403 });
    expect(useSession.getState().user?.mustChangePassword).toBe(true);
  });
});

describe('adminRequest', () => {
  it('calls /admin and unwraps the data envelope', async () => {
    const fn = mockFetch(json(200, { data: { userId: 'u1' }, meta: {} }));
    await expect(adminRequest('/me')).resolves.toEqual({ userId: 'u1' });
    expect(fn.mock.calls[0]?.[0]).toBe('/admin/me');
  });
});
