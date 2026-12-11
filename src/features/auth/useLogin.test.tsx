import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/client';
import { json, mockFetch } from '@/test/fetch';
import { useSession } from '@/stores/session';
import { loginErrorKey, useLogin } from './useLogin';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const me = {
  userId: 'u1',
  name: 'Admin',
  phone: '+923007654321',
  email: null,
  roleId: 'admin',
  roleName: 'Admin',
  areas: ['live', 'rides'],
  mustChangePassword: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
  useSession.getState().signOut();
});

async function login(phone: string, secret: string) {
  const { result } = renderHook(() => useLogin(), { wrapper });
  act(() => result.current.mutate({ phone, secret }));
  await waitFor(() => expect(result.current.isPending).toBe(false));
  return result.current;
}

describe('useLogin', () => {
  it('signs staff in at /admin/auth/sign-in and keeps the token and me', async () => {
    const fn = mockFetch(json(200, { data: { accessToken: 'jwt', expiresAt: '2026-12-11T20:00:00Z', me } }));
    const res = await login('03007654321', 'admin1234');
    expect(fn.mock.calls[0]?.[0]).toBe('/admin/auth/sign-in');
    expect(JSON.parse(String(fn.mock.calls[0]?.[1]?.body))).toEqual({ phone: '03007654321', password: 'admin1234' });
    expect(res.data?.areas).toEqual(['live', 'rides']);
    expect(useSession.getState()).toMatchObject({ token: 'jwt', user: { roleId: 'admin' } });
  });

  it('maps a wrong password to its message and stays signed out', async () => {
    mockFetch(json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'no' } }));
    const res = await login('03007654321', 'wrongpass');
    expect(loginErrorKey(res.error)).toBe('Wrong phone number or password.');
    expect(useSession.getState().token).toBeNull();
  });
});

it('maps throttling and unknown errors', () => {
  expect(loginErrorKey(new ApiError(429, 'RATE_LIMITED', 'x'))).toMatch(/Too many tries/);
  expect(loginErrorKey(new ApiError(500, 'boom', 'x'))).toMatch(/connection/);
});
