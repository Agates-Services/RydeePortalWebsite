import type { AuditEntry } from '@/api/types';

export const ACTION_LABEL: Record<string, string> = {
  'auth.sign_in': 'Signed in',
  'auth.sign_in_failed': 'Failed sign-in',
  'auth.sign_out': 'Signed out',
  'me.update': 'Edited own profile',
  'me.password.change': 'Changed password',
  'sessions.sign_out_all': 'Signed out everywhere',
  'export.csv': 'Exported CSV',
  'staff.recover': 'Recovered staff account',
  'rider.doc.upload': 'Uploaded document',
  'rider.doc.delete': 'Deleted document',
  'user.create': 'Added user',
  'user.update': 'Edited user',
  'user.password-change': 'Changed password',
  'customer.block': 'Blocked customer',
  'customer.unblock': 'Unblocked customer',
  'customer.update': 'Edited customer',
  'customer.password.reset': 'Reset customer password',
  'customer.message': 'Messaged customer',
  'rider.update': 'Edited rider profile',
  'rider.status': 'Changed rider status',
  'rider.activate': 'Approved rider',
  'rider.pin-reset': 'Reset rider PIN',
  'rider.add': 'Added rider',
  'rider.approve': 'Approved rider',
  'rider.pin.reset': 'Reset rider PIN',
  'rider.doc.approve': 'Approved document',
  'rider.doc.reject': 'Rejected document',
  'rider.block': 'Blocked rider',
  'rider.unblock': 'Unblocked rider',
  'rider.message': 'Messaged rider',
  'document.upload': 'Uploaded document',
  'document.review': 'Reviewed document',
  'document.delete': 'Deleted document',
  'ride.assign': 'Assigned rider',
  'ride.status': 'Changed ride status',
  'ride.cancel': 'Cancelled ride',
  'ride.refund': 'Refunded a ride',
  'dispatch.assign': 'Reserved ride for a rider',
  'dispatch.widen': 'Sent request to more riders',
  'dispatch.cancel': 'Cancelled ride request',
  'sos.note': 'Added SOS note',
  'sos.resolve': 'Resolved SOS',
  'report.status': 'Changed report status',
  'report.warn': 'Warned reported person',
  'ticket.create': 'Created ticket',
  'ticket.update': 'Updated ticket',
  'settings.update': 'Changed settings',
  'fares.update': 'Changed fares',
  'staff.create': 'Added staff',
  'staff.update': 'Edited staff',
  'staff.disable': 'Disabled staff',
  'staff.enable': 'Enabled staff',
  'staff.password.reset': 'Reset staff password',
  'staff.sign_out': 'Signed staff out',
  'staff.remove': 'Removed staff',
  'role.create': 'Created role',
  'role.update': 'Edited role',
  'role.permissions': 'Changed role permissions',
  'role.delete': 'Deleted role',
  'security.update': 'Changed sign-in security',
};

// Unknown actions fall back to the backend's own label, then the raw action name.
export const actionLabel = (action: string, label?: string) => ACTION_LABEL[action] ?? label ?? action;

// Nested details (settings `changed`, fares `new`) read as "key value"; the `old` values are left out.
const text = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'object')
    return Object.entries(v)
      .map(([k, x]) => (typeof x === 'object' && x !== null ? k : `${k} ${String(x)}`))
      .join(', ');
  return String(v);
};

export function auditSummary(e: AuditEntry): string {
  const parts = [e.targetLabel ?? e.targetId];
  for (const [k, v] of Object.entries(e.details)) {
    const s = k === 'old' ? null : text(v);
    if (!s) continue;
    parts.push(k === 'to' ? `→ ${s}` : k === 'fields' ? s.split(',').join(', ') : s);
  }
  return parts.filter(Boolean).join(' · ');
}
