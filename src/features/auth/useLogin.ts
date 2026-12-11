import { useMutation } from '@tanstack/react-query';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/client';
import { useSession, type SessionUser } from '@/stores/session';

async function login(phone: string, password: string): Promise<SessionUser> {
  const res = await authApi.signIn(phone, password);
  useSession.getState().signIn({ token: res.accessToken, user: res.me });
  return res.me;
}

export function useLogin() {
  return useMutation({ mutationFn: ({ phone, secret }: { phone: string; secret: string }) => login(phone, secret) });
}

export function loginErrorKey(e: unknown): string {
  if (isApiError(e, 'INVALID_CREDENTIALS')) return 'Wrong phone number or password.';
  if (isApiError(e, 'RATE_LIMITED')) return 'Too many tries. Wait a few minutes and try again.';
  if (isApiError(e, 'VALIDATION_ERROR')) return 'Enter your phone number and password.';
  return 'Could not sign in. Check your connection and try again.';
}
