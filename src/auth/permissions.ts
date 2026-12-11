import type { SessionUser } from '@/stores/session';

export type RouteId =
  | 'dashboard'
  | 'live'
  | 'dispatch'
  | 'rides'
  | 'ride'
  | 'riders'
  | 'rider'
  | 'applications'
  | 'customers'
  | 'customer'
  | 'safety'
  | 'support'
  | 'chat'
  | 'payments'
  | 'promos'
  | 'pricing'
  | 'notify'
  | 'reports'
  | 'staff'
  | 'settings'
  | 'audit'
  | 'profile';

export type AreaId =
  | 'live'
  | 'rides'
  | 'riders'
  | 'customers'
  | 'support'
  | 'safety'
  | 'money'
  | 'pricing'
  | 'notify'
  | 'reports'
  | 'admin';

export const AREAS: { id: AreaId; label: string; routes: RouteId[] }[] = [
  { id: 'live', label: 'Live map & ride requests', routes: ['live', 'dispatch'] },
  { id: 'rides', label: 'Rides', routes: ['rides', 'ride'] },
  { id: 'riders', label: 'Riders & applications', routes: ['riders', 'rider', 'applications'] },
  { id: 'customers', label: 'Customers', routes: ['customers', 'customer'] },
  { id: 'support', label: 'Support & live chat', routes: ['support', 'chat'] },
  { id: 'safety', label: 'Safety & SOS', routes: ['safety'] },
  { id: 'money', label: 'Payments', routes: ['payments'] },
  { id: 'pricing', label: 'Promotions & fares', routes: ['promos', 'pricing'] },
  { id: 'notify', label: 'Notifications', routes: ['notify'] },
  { id: 'reports', label: 'Reports', routes: ['reports'] },
  { id: 'admin', label: 'Staff, settings & activity log', routes: ['staff', 'settings', 'audit'] },
];

// Screens whose backend is deferred this iteration: shown locked in the menu, never opened or queried.
export const DEFERRED_ROUTES: ReadonlySet<RouteId> = new Set([
  'dispatch',
  'chat',
  'support',
  'payments',
  'promos',
  'pricing',
  'reports',
  'safety',
  'notify',
]);

export const isDeferred = (route: RouteId) => DEFERRED_ROUTES.has(route);

type Access = Pick<SessionUser, 'areas' | 'mustChangePassword'> | null | undefined;

export function canAccess(user: Access, route: RouteId): boolean {
  return !isDeferred(route) && roleAllows(user, route);
}

export function roleAllows(user: Access, route: RouteId): boolean {
  if (!user) return false;
  if (user.mustChangePassword) return route === 'profile';
  if (route === 'dashboard' || route === 'profile') return true;
  const area = AREAS.find((a) => a.routes.includes(route));
  return !area || user.areas.includes(area.id);
}
