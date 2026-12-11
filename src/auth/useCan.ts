import { useCallback } from 'react';
import { useSession } from '@/stores/session';
import { canAccess, roleAllows, type RouteId } from './permissions';

export function useCan() {
  const user = useSession((s) => s.user);
  return useCallback((route: RouteId) => canAccess(user, route), [user]);
}

export function useRoleAllows() {
  const user = useSession((s) => s.user);
  return useCallback((route: RouteId) => roleAllows(user, route), [user]);
}
