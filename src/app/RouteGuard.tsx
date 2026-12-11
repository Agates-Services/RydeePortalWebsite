import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { RouteId } from '@/auth/permissions';
import { useCan } from '@/auth/useCan';
import { useT } from '@/i18n';
import { useSession } from '@/stores/session';
import { paths, TITLES } from './paths';

export function RequireAuth({ children }: { children: ReactNode }) {
  const token = useSession((s) => s.token);
  const location = useLocation();
  if (!token) return <Navigate to={paths.login} replace state={{ from: location.pathname }} />;
  return children;
}

export function Guard({ route, children }: { route: RouteId; children: ReactNode }) {
  const can = useCan();
  const t = useT();
  const mustChange = useSession((s) => s.user?.mustChangePassword);
  const title = TITLES[route];
  useEffect(() => {
    document.title = `${t(title)} · RydeE Admin`;
  }, [t, title]);
  if (mustChange && route !== 'profile') return <Navigate to={paths.profile} replace />;
  if (!can(route)) return <Navigate to={paths.dashboard} replace />;
  return children;
}

export function HomeRedirect() {
  return <Navigate to={paths.dashboard} replace />;
}
