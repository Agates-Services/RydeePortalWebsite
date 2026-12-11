import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import type { RouteId } from '@/auth/permissions';
import { LoginPage } from '@/features/auth/LoginPage';
import { AppShell } from './AppShell';
import { ErrorPage, NotFound, PageLoading } from './Fallbacks';
import { Guard, HomeRedirect, RequireAuth } from './RouteGuard';

const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const Pages = {
  dashboard: page(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage'),
  live: page(() => import('@/features/live/LivePage'), 'LivePage'),
  dispatch: page(() => import('@/features/dispatch/DispatchPage'), 'DispatchPage'),
  rides: page(() => import('@/features/rides/RidesPage'), 'RidesPage'),
  ride: page(() => import('@/features/rides/RidePage'), 'RidePage'),
  riders: page(() => import('@/features/riders/RidersPage'), 'RidersPage'),
  rider: page(() => import('@/features/riders/RiderPage'), 'RiderPage'),
  applications: page(() => import('@/features/applications/ApplicationsPage'), 'ApplicationsPage'),
  customers: page(() => import('@/features/customers/CustomersPage'), 'CustomersPage'),
  customer: page(() => import('@/features/customers/CustomerPage'), 'CustomerPage'),
  safety: page(() => import('@/features/safety/SafetyPage'), 'SafetyPage'),
  support: page(() => import('@/features/support/SupportPage'), 'SupportPage'),
  chat: page(() => import('@/features/chat/ChatPage'), 'ChatPage'),
  payments: page(() => import('@/features/payments/PaymentsPage'), 'PaymentsPage'),
  promos: page(() => import('@/features/promos/PromosPage'), 'PromosPage'),
  pricing: page(() => import('@/features/pricing/PricingPage'), 'PricingPage'),
  notify: page(() => import('@/features/notify/NotifyPage'), 'NotifyPage'),
  reports: page(() => import('@/features/reports/ReportsPage'), 'ReportsPage'),
  staff: page(() => import('@/features/staff/StaffPage'), 'StaffPage'),
  settings: page(() => import('@/features/settings/SettingsPage'), 'SettingsPage'),
  audit: page(() => import('@/features/audit/AuditPage'), 'AuditPage'),
  profile: page(() => import('@/features/profile/ProfilePage'), 'ProfilePage'),
} satisfies Record<RouteId, ComponentType>;

const guarded = (route: RouteId): ReactNode => {
  const C = Pages[route];
  return (
    <Guard route={route}>
      <Suspense fallback={<PageLoading />}>
        <C />
      </Suspense>
    </Guard>
  );
};

const r = (path: string, route: RouteId): RouteObject => ({ path, element: guarded(route) });

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <ErrorPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomeRedirect /> },
      r('dashboard', 'dashboard'),
      r('live', 'live'),
      r('dispatch', 'dispatch'),
      r('rides', 'rides'),
      r('rides/:rideId', 'ride'),
      r('riders', 'riders'),
      r('riders/:riderId', 'rider'),
      r('applications', 'applications'),
      r('customers', 'customers'),
      r('customers/:customerId', 'customer'),
      r('safety', 'safety'),
      r('support', 'support'),
      r('chat', 'chat'),
      r('payments', 'payments'),
      r('promos', 'promos'),
      r('pricing', 'pricing'),
      r('notify', 'notify'),
      r('reports', 'reports'),
      r('staff', 'staff'),
      r('settings', 'settings'),
      r('audit', 'audit'),
      r('profile', 'profile'),
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
