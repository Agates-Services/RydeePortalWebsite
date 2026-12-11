import type { ReactNode } from 'react';
import { useT } from '@/i18n';

const BADGE: Record<string, [string, string]> = {
  completed: ['green', 'Completed'],
  cancelled: ['red', 'Cancelled'],
  no_show: ['orange', 'No-show'],
  expired: ['', 'Expired'],
  matching: ['orange pulse', 'Requesting'],
  requested: ['orange pulse', 'Requesting'],
  accepted: ['blue pulse', 'Going to pickup'],
  to_pickup: ['blue pulse', 'Going to pickup'],
  arrived: ['purple pulse', 'Arrived · waiting'],
  in_progress: ['green pulse', 'On trip'],
  on_trip: ['green pulse', 'On trip'],
  active: ['green', 'Active'],
  pending: ['orange', 'Pending'],
  blocked: ['red', 'Blocked'],
  disabled: ['', 'Disabled'],
  inactive: ['', 'Disabled'],
  open: ['red', 'Open'],
  resolved: ['green', 'Resolved'],
  reviewing: ['orange', 'Reviewing'],
  closed: ['', 'Closed'],
  invited: ['blue', 'Invited'],
  due: ['orange', 'Due'],
  paid: ['green', 'Paid'],
  on_hold: ['red', 'On hold'],
  ended: ['', 'Ended'],
  scheduled: ['blue', 'Scheduled'],
  verified: ['green', 'Verified'],
  approved: ['green', 'Verified'],
  missing: ['red', 'Missing'],
  rejected: ['red', 'Rejected'],
  online: ['green', 'Online'],
  offline: ['', 'Offline'],
  waiting: ['green', 'Waiting for rides'],
  high: ['red', 'High'],
  medium: ['orange', 'Medium'],
  low: ['', 'Low'],
};

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  const [cls, label] = BADGE[status] ?? ['', status];
  return (
    <span className={`badge ${cls}`}>
      <i />
      {t(label)}
    </span>
  );
}

export function Badge({ tone = '', children }: { tone?: string; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
