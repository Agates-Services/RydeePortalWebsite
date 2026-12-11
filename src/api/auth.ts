import { adminRequest } from './client';
import type { AreaId } from '@/auth/permissions';

export interface Me {
  userId: string;
  name: string;
  phone: string;
  email: string | null;
  roleId: string | null;
  roleName: string | null;
  areas: AreaId[];
  mustChangePassword: boolean;
}

export interface SignIn {
  accessToken: string;
  expiresAt: string;
  me: Me;
}

export const authApi = {
  signIn: (phone: string, password: string) =>
    adminRequest<SignIn>('/auth/sign-in', { method: 'POST', body: { phone, password }, auth: false }),
  signOut: () => adminRequest<void>('/auth/sign-out', { method: 'POST' }),
  me: () => adminRequest<Me>('/me'),
  updateMe: (name: string) => adminRequest<Me>('/me', { method: 'PATCH', body: { name } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    adminRequest<void>('/me/password', { method: 'POST', body: { currentPassword, newPassword } }),
};
