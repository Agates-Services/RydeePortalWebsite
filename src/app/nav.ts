import type { RouteId } from '@/auth/permissions';
import type { IconName } from '@/design/icons';

export type CountKey = 'requests' | 'applications' | 'sos' | 'tickets' | 'chats';

export interface NavItem {
  route: Exclude<RouteId, 'ride' | 'rider' | 'customer'>;
  icon: IconName;
  label: string;
  count?: CountKey;
  hot?: boolean;
}

export const NAV: [string, NavItem[]][] = [
  [
    'Overview',
    [
      { route: 'dashboard', icon: 'grid', label: 'Dashboard' },
      { route: 'live', icon: 'map', label: 'Live map' },
      { route: 'dispatch', icon: 'bolt', label: 'Ride requests', count: 'requests', hot: true },
      { route: 'rides', icon: 'history', label: 'Rides' },
    ],
  ],
  [
    'People',
    [
      { route: 'riders', icon: 'bike', label: 'Riders' },
      { route: 'applications', icon: 'fileCheck', label: 'Rider applications', count: 'applications' },
      { route: 'customers', icon: 'users', label: 'Customers' },
    ],
  ],
  [
    'Help & safety',
    [
      { route: 'safety', icon: 'sos', label: 'Safety & SOS', count: 'sos', hot: true },
      { route: 'support', icon: 'ticket', label: 'Support tickets', count: 'tickets' },
      { route: 'chat', icon: 'chat', label: 'Live chat', count: 'chats' },
    ],
  ],
  [
    'Money',
    [
      { route: 'payments', icon: 'wallet', label: 'Payments' },
      { route: 'promos', icon: 'gift', label: 'Promotions' },
    ],
  ],
  [
    'Manage',
    [
      { route: 'pricing', icon: 'tag', label: 'Fares & zones' },
      { route: 'notify', icon: 'bell', label: 'Notifications' },
      { route: 'reports', icon: 'chart', label: 'Reports' },
      { route: 'staff', icon: 'shield', label: 'Staff & roles' },
      { route: 'settings', icon: 'settings', label: 'App settings' },
      { route: 'audit', icon: 'list', label: 'Activity log' },
    ],
  ],
];
